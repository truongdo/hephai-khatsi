import { canActOnOrgPart } from '#/domain/authz/registrations'
import { canDecideOrgList } from '#/domain/authz/retreatOrgLists'
import { canManageRetreat, canViewRetreat } from '#/domain/authz/retreats'
import { isHePhaiScope, type Caller } from '#/domain/authz/caller'
import { DATA_API_MAX_PAGE_SIZE as MAX_PAGE_SIZE } from '#/domain/dataApiLimits'
import { DomainError } from '#/domain/errors'
import type { Retreat, RetreatStatus } from '#/domain/retreat'
import type { RetreatAction, RetreatActionKind } from '#/domain/retreatAction'
import {
  effectiveOrgListStatus,
  type OrgListStatus,
  type RetreatOrgList,
} from '#/domain/retreatOrgList'
import {
  assertCanAcceptOrgList,
  assertCanFinalizeGiaoDoan,
  assertCanFinalizeHePhai,
  assertCanReturnOrgList,
  assertCanSendOrgList,
  assertCanSetRoom,
} from '#/domain/retreatOrgListRules'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type { SanghaType } from '#/domain/types'
import type {
  AcceptedAttendee,
  FinalizeResult,
  ListOrgListsResult,
  ListRetreatActionsResult,
  OrgListSummaryItem,
} from '#/repositories/retreatOrgListRepo'
import type { DataContext } from '../context'
import { optionalBooleanField, optionalIntField, optionalStringField, stringField, type Body } from '../input'
import { decodeCursor, encodeCursor, type Filter } from '../listPage'
import { authorize, type Versioned } from '../records'
import { route, type DataRoute } from '../route'
import { registrationFromRow, type RegistrationRow } from '../rows/registration'
import type { ColumnValue } from '../rows/rowValues'
import { retreatFromRow, retreatToRow, type RetreatRow } from '../rows/retreat'
import {
  chunk,
  conflictGuard,
  insertStatement,
  newRecordId,
  placeholders,
  runBatch,
  selectAll,
  selectByIds,
  selectFirst,
  updateVersionedRowsStatements,
  updateVersionedStatement,
} from '../sql'
import { keysetFilter, listOrder } from './registrations'

// Phase 5: org lists of a hệ phái retreat (send / accept / return, R18–R19),
// finalize (R20–R22, QR tokens R32), direct room input (R31) and the action
// history (R23). `retreat_org_lists` is keyed by (retreat_id, org_unit_id);
// a missing row is `chua_gui`.

const DEFAULT_ACCEPTED_PAGE_SIZE = 50
const DEFAULT_ACTIONS_PAGE_SIZE = 50
const MAX_RETURN_NOTE_LENGTH = 1000
const MAX_ROOM_LENGTH = 50
/** Three bound parameters per row in the QR token update, under the 100 limit. */
const QR_ROWS_PER_STATEMENT = 32

// --- rows ---

type OrgListRow = {
  retreat_id: string
  org_unit_id: string
  status: OrgListStatus
  sent_by: string | null
  sent_at: string | null
  approved_count: number | null
  return_note: string | null
  decided_by: string | null
  decided_at: string | null
  version: number
}

function orgListFromRow(row: OrgListRow): RetreatOrgList {
  return {
    retreatId: row.retreat_id,
    orgUnitId: row.org_unit_id,
    status: row.status,
    sentBy: row.sent_by,
    sentAt: row.sent_at,
    approvedCount: row.approved_count,
    returnNote: row.return_note,
    decidedBy: row.decided_by,
    decidedAt: row.decided_at,
    version: row.version,
  }
}

type ActionRow = {
  id: string
  retreat_id: string
  org_unit_id: string | null
  action: RetreatActionKind
  actor: string
  at: string
  note: string | null
  data: string | null
}

function actionFromRow(row: ActionRow): RetreatAction {
  return {
    id: row.id,
    retreatId: row.retreat_id,
    orgUnitId: row.org_unit_id,
    action: row.action,
    actor: row.actor,
    at: row.at,
    note: row.note,
    data: row.data ? (JSON.parse(row.data) as Record<string, unknown>) : null,
  }
}

function actionInsert(
  ctx: DataContext,
  action: Omit<RetreatAction, 'id' | 'actor' | 'at'>,
): D1PreparedStatement {
  return insertStatement(ctx.db, 'retreat_actions', {
    id: newRecordId(),
    retreat_id: action.retreatId,
    org_unit_id: action.orgUnitId,
    action: action.action,
    actor: ctx.caller?.uid ?? '',
    at: ctx.now,
    note: action.note,
    data: action.data ? JSON.stringify(action.data) : null,
  })
}

// --- shared reads and guards ---

type StoredRetreat = { retreat: Retreat; version: number }

async function readRetreat(db: D1Database, id: string): Promise<StoredRetreat> {
  const row = await selectFirst<Versioned<RetreatRow>>(db, 'SELECT * FROM retreats WHERE id = ?', [id])
  if (!row) throw new DomainError('NOT_FOUND', 'Retreat not found')
  return { retreat: retreatFromRow(row), version: row.version }
}

async function readOrgList(db: D1Database, retreatId: string, orgUnitId: string): Promise<OrgListRow | null> {
  return selectFirst<OrgListRow>(
    db,
    'SELECT * FROM retreat_org_lists WHERE retreat_id = ? AND org_unit_id = ?',
    [retreatId, orgUnitId],
  )
}

type PartCounts = { total: number; approved: number; pending: number }

/** Non-cancelled registrations of one org part, by status. */
async function readPartCounts(db: D1Database, retreatId: string, orgUnitId: string): Promise<PartCounts> {
  const row = await selectFirst<PartCounts>(
    db,
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(status = 'approved'), 0) AS approved,
            COALESCE(SUM(status = 'pending'), 0) AS pending
     FROM retreat_registrations
     WHERE retreat_id = ? AND org_unit_id = ? AND status <> 'cancelled'`,
    [retreatId, orgUnitId],
  )
  return row ?? { total: 0, approved: 0, pending: 0 }
}

/** Aborts the batch (CONFLICT) when the retreat left these statuses after it was read. */
function retreatStatusGuard(
  db: D1Database,
  retreatId: string,
  statuses: readonly RetreatStatus[],
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO write_conflicts
       SELECT 1 WHERE NOT EXISTS (
         SELECT 1 FROM retreats WHERE id = ? AND status IN (${placeholders(statuses.length)}))`,
    )
    .bind(retreatId, ...statuses)
}

/** Aborts the batch when the org part's approved / pending counts moved since they were read. */
function partCountsGuard(db: D1Database, retreatId: string, orgUnitId: string, counts: PartCounts): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO write_conflicts
       SELECT 1 FROM (
         SELECT COALESCE(SUM(status = 'approved'), 0) AS approved,
                COALESCE(SUM(status = 'pending'), 0) AS pending
         FROM retreat_registrations WHERE retreat_id = ? AND org_unit_id = ? AND status <> 'cancelled')
       WHERE approved <> ? OR pending <> ?`,
    )
    .bind(retreatId, orgUnitId, counts.approved, counts.pending)
}

const ORG_LIST_COLUMNS = [
  'status',
  'sent_by',
  'sent_at',
  'approved_count',
  'return_note',
  'decided_by',
  'decided_at',
] as const

/**
 * Writes the org list row: an update guarded by the read `version`, or an
 * insert that must not find a row; followed by `conflictGuard`.
 */
function writeOrgListStatements(
  db: D1Database,
  before: OrgListRow | null,
  after: RetreatOrgList,
): D1PreparedStatement[] {
  const values = [
    after.status,
    after.sentBy,
    after.sentAt,
    after.approvedCount,
    after.returnNote,
    after.decidedBy,
    after.decidedAt,
  ]
  const write = before
    ? db
        .prepare(
          `UPDATE retreat_org_lists SET ${ORG_LIST_COLUMNS.map((column) => `${column} = ?`).join(', ')},
             version = version + 1
           WHERE retreat_id = ? AND org_unit_id = ? AND version = ?`,
        )
        .bind(...values, after.retreatId, after.orgUnitId, before.version)
    : db
        .prepare(
          `INSERT INTO retreat_org_lists (retreat_id, org_unit_id, ${ORG_LIST_COLUMNS.join(', ')}, version)
           VALUES (?, ?, ${placeholders(ORG_LIST_COLUMNS.length)}, 1) ON CONFLICT DO NOTHING`,
        )
        .bind(after.retreatId, after.orgUnitId, ...values)
  return [write, conflictGuard(db)]
}

/** The giáo đoàn admin's own org unit; null for the hệ phái scope (every org unit). */
function callerOrgScope(caller: Caller): string | null {
  if (isHePhaiScope(caller)) return null
  const orgUnitId = caller?.claims?.orgUnitId ?? null
  authorize(orgUnitId !== null)
  return orgUnitId
}

// --- list (Tổng hợp) ---

type ListInput = { retreatId: string; includeAccepted: boolean; cursor?: string; limit: number }

type CountRow = { org_unit_id: string; total: number; approved: number; pending: number }
type OrgUnitRow = { id: string; name: string; sort_order: number }

type AcceptedRow = Pick<
  RegistrationRow,
  'id' | 'room' | 'status' | 'participation' | 'org_unit_id' | 'updated_at'
> & {
  m_id: string
  m_sangha_type: SanghaType
  m_rank: string | null
  m_year: number | null
  m_phap_danh: string | null
  m_the_danh: string | null
  m_ha_lap: number | null
  o_name: string
  o_sort_order: number
  [key: `k${number}`]: ColumnValue
}

const ACCEPTED_ORDER = listOrder(undefined, 'asc')

/** Approved registrations of the `da_nhan` org lists, in the R24 order; one join per page. */
async function readAcceptedPage(
  db: D1Database,
  input: ListInput,
  orgUnitId: string | null,
): Promise<{ items: AcceptedAttendee[]; nextCursor: string | null }> {
  const filters: Filter[] = [{ sql: `l.retreat_id = ? AND l.status = 'da_nhan'`, params: [input.retreatId] }]
  if (orgUnitId !== null) filters.push({ sql: 'l.org_unit_id = ?', params: [orgUnitId] })
  if (input.cursor) filters.push(keysetFilter(ACCEPTED_ORDER, input.cursor))
  const keyColumns = ACCEPTED_ORDER.keys.map((key, i) => `(${key.sql}) AS k${i}`).join(', ')
  const rows = await selectAll<AcceptedRow>(
    db,
    `SELECT r.id, r.room, r.status, r.participation, r.org_unit_id, r.updated_at,
            m.id AS m_id, m.sangha_type AS m_sangha_type, m.giao_pham_he_phai_rank AS m_rank,
            m.tho_gioi_ty_kheo_year AS m_year,
            json_extract(m.data, '$.phapDanh') AS m_phap_danh,
            json_extract(m.data, '$.theDanh') AS m_the_danh,
            json_extract(m.data, '$.haLap') AS m_ha_lap,
            o.name AS o_name, o.sort_order AS o_sort_order, ${keyColumns}
     FROM retreat_org_lists l
     JOIN retreat_registrations r
       ON r.retreat_id = l.retreat_id AND r.org_unit_id = l.org_unit_id AND r.status = 'approved'
     JOIN members m ON m.id = r.member_id
     JOIN org_units o ON o.id = r.org_unit_id
     WHERE ${filters.map((filter) => filter.sql).join(' AND ')}
     ORDER BY ${ACCEPTED_ORDER.orderBySql}
     LIMIT ?`,
    [...filters.flatMap((filter) => filter.params), input.limit + 1],
  )
  const page = rows.slice(0, input.limit)
  const last = page[page.length - 1]
  const nextCursor =
    rows.length > input.limit && last
      ? encodeCursor([JSON.stringify(ACCEPTED_ORDER.keys.map((_, i) => last[`k${i}`])), last.id])
      : null
  return {
    items: page.map((row) => ({
      registration: {
        id: row.id,
        room: row.room,
        status: row.status,
        participation: row.participation,
        orgUnitId: row.org_unit_id,
        updatedAt: row.updated_at,
      },
      member: {
        id: row.m_id,
        phapDanh: row.m_phap_danh ?? null,
        theDanh: row.m_the_danh ?? null,
        sanghaType: row.m_sangha_type,
        giaoPhamHePhaiRank: row.m_rank,
        thoGioiTyKheoYear: row.m_year,
        haLap: row.m_ha_lap ?? null,
      },
      orgUnit: { id: row.org_unit_id, name: row.o_name, sortOrder: row.o_sort_order },
    })),
    nextCursor,
  }
}

/**
 * One row per org unit with registrations (or an org list row), live counts,
 * the finalize warning data and optionally a page of accepted attendees. A
 * giáo đoàn admin sees only their org unit.
 */
async function list(ctx: DataContext, input: ListInput): Promise<ListOrgListsResult> {
  const { db, caller } = ctx
  const { retreat } = await readRetreat(db, input.retreatId)
  authorize(canViewRetreat(caller, retreat))
  const orgUnitId = callerOrgScope(caller)
  const orgFilter = orgUnitId === null ? '' : 'AND org_unit_id = ?'
  const params: ColumnValue[] = orgUnitId === null ? [input.retreatId] : [input.retreatId, orgUnitId]

  const [counts, lists, accepted] = await Promise.all([
    selectAll<CountRow>(
      db,
      `SELECT org_unit_id, COUNT(*) AS total,
              COALESCE(SUM(status = 'approved'), 0) AS approved,
              COALESCE(SUM(status = 'pending'), 0) AS pending
       FROM retreat_registrations
       WHERE retreat_id = ? ${orgFilter} AND status <> 'cancelled'
       GROUP BY org_unit_id`,
      params,
    ),
    selectAll<OrgListRow>(db, `SELECT * FROM retreat_org_lists WHERE retreat_id = ? ${orgFilter}`, params),
    input.includeAccepted ? readAcceptedPage(db, input, orgUnitId) : Promise.resolve(null),
  ])
  const countsByOrg = new Map(counts.map((row) => [row.org_unit_id, row]))
  const listsByOrg = new Map(lists.map((row) => [row.org_unit_id, row]))
  const orgUnitIds = [...new Set([...countsByOrg.keys(), ...listsByOrg.keys()])]
  const orgUnits = new Map(
    (await selectByIds<OrgUnitRow>(db, 'org_units', orgUnitIds)).map((row) => [row.id, row]),
  )

  const items: OrgListSummaryItem[] = orgUnitIds
    .map((id) => {
      const unit = orgUnits.get(id)
      const count = countsByOrg.get(id)
      const listRow = listsByOrg.get(id)
      return {
        orgUnit: { id, name: unit?.name ?? id, sortOrder: unit?.sort_order ?? Number.MAX_SAFE_INTEGER },
        list: listRow ? orgListFromRow(listRow) : null,
        registrationCount: count?.total ?? 0,
        approvedCount: count?.approved ?? 0,
        pendingCount: count?.pending ?? 0,
      }
    })
    .sort((a, b) => a.orgUnit.sortOrder - b.orgUnit.sortOrder || a.orgUnit.id.localeCompare(b.orgUnit.id))

  return {
    items,
    notAcceptedOrgUnits: items
      .filter((item) => item.registrationCount > 0 && item.list?.status !== 'da_nhan')
      .map((item) => ({
        id: item.orgUnit.id,
        name: item.orgUnit.name,
        status: effectiveOrgListStatus(item.list?.status),
      })),
    acceptedListCount: lists.filter((row) => row.status === 'da_nhan').length,
    accepted,
  }
}

// --- send / accept / return ---

type OrgPartInput = { retreatId: string; orgUnitId: string }

/** R18: the org part's list goes up with the live approved count; registrations freeze. */
async function send(ctx: DataContext, input: OrgPartInput): Promise<RetreatOrgList> {
  const { db, caller } = ctx
  const { retreat } = await readRetreat(db, input.retreatId)
  authorize(canActOnOrgPart(caller, retreat, input.orgUnitId))
  const [before, counts] = await Promise.all([
    readOrgList(db, input.retreatId, input.orgUnitId),
    readPartCounts(db, input.retreatId, input.orgUnitId),
  ])
  assertCanSendOrgList({
    retreat,
    orgListStatus: before?.status ?? null,
    hasRegistrations: counts.total > 0,
    hasPending: counts.pending > 0,
  })
  const after: RetreatOrgList = {
    retreatId: input.retreatId,
    orgUnitId: input.orgUnitId,
    status: 'da_gui',
    sentBy: caller?.uid ?? null,
    sentAt: ctx.now,
    approvedCount: counts.approved,
    returnNote: null,
    decidedBy: null,
    decidedAt: null,
    version: (before?.version ?? 0) + 1,
  }
  await runBatch(db, [
    retreatStatusGuard(db, input.retreatId, ['closed']),
    partCountsGuard(db, input.retreatId, input.orgUnitId, counts),
    ...writeOrgListStatements(db, before, after),
    actionInsert(ctx, {
      retreatId: input.retreatId,
      orgUnitId: input.orgUnitId,
      action: 'send',
      note: null,
      data: { approvedCount: counts.approved },
    }),
  ])
  return after
}

/** Reads what accept / return need: the retreat (hệ phái scope only) and the org list. */
async function readForDecision(
  ctx: DataContext,
  input: OrgPartInput,
): Promise<{ retreat: Retreat; before: OrgListRow | null }> {
  const { retreat } = await readRetreat(ctx.db, input.retreatId)
  authorize(canDecideOrgList(ctx.caller, retreat))
  return { retreat, before: await readOrgList(ctx.db, input.retreatId, input.orgUnitId) }
}

const UNDECIDED_RETREAT_STATUSES: readonly RetreatStatus[] = ['draft', 'open', 'closed']

/** R19: hệ phái accepts a sent list. */
async function accept(ctx: DataContext, input: OrgPartInput): Promise<RetreatOrgList> {
  const { retreat, before } = await readForDecision(ctx, input)
  assertCanAcceptOrgList({ retreat, orgListStatus: before?.status ?? null })
  // assertCanAcceptOrgList requires `da_gui`, so the row exists.
  const after: RetreatOrgList = {
    ...orgListFromRow(before!),
    status: 'da_nhan',
    decidedBy: ctx.caller?.uid ?? null,
    decidedAt: ctx.now,
    version: before!.version + 1,
  }
  await runBatch(ctx.db, [
    retreatStatusGuard(ctx.db, input.retreatId, UNDECIDED_RETREAT_STATUSES),
    ...writeOrgListStatements(ctx.db, before, after),
    actionInsert(ctx, {
      retreatId: input.retreatId,
      orgUnitId: input.orgUnitId,
      action: 'accept',
      note: null,
      data: { approvedCount: after.approvedCount },
    }),
  ])
  return after
}

/** R19: hệ phái returns a sent or accepted list (note required); the org part unfreezes. */
async function returnList(ctx: DataContext, input: OrgPartInput & { note: string }): Promise<RetreatOrgList> {
  const { retreat, before } = await readForDecision(ctx, input)
  assertCanReturnOrgList({ retreat, orgListStatus: before?.status ?? null, note: input.note })
  const note = input.note.trim()
  const after: RetreatOrgList = {
    ...orgListFromRow(before!),
    status: 'da_tra_lai',
    returnNote: note,
    decidedBy: ctx.caller?.uid ?? null,
    decidedAt: ctx.now,
    version: before!.version + 1,
  }
  await runBatch(ctx.db, [
    retreatStatusGuard(ctx.db, input.retreatId, UNDECIDED_RETREAT_STATUSES),
    ...writeOrgListStatements(ctx.db, before, after),
    actionInsert(ctx, {
      retreatId: input.retreatId,
      orgUnitId: input.orgUnitId,
      action: 'return',
      note,
      data: null,
    }),
  ])
  return after
}

// --- finalize ---

/** R32: an unguessable per-retreat token, unrelated to the member's phone, CCCD or id. */
function newQrToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

type ApprovedRow = { id: string; version: number; org_unit_id: string }

/** Sets `official` and a distinct QR token on rows still at their read version, per chunk. */
function officialStatements(ctx: DataContext, rows: readonly ApprovedRow[]): D1PreparedStatement[] {
  return chunk(rows, QR_ROWS_PER_STATEMENT).flatMap((rowChunk) => [
    ctx.db
      .prepare(
        `UPDATE retreat_registrations
         SET participation = 'official', qr_token = v.column3, updated_at = ?, version = version + 1
         FROM (VALUES ${rowChunk.map(() => '(?, ?, ?)').join(', ')}) AS v
         WHERE retreat_registrations.id = v.column1 AND retreat_registrations.version = v.column2`,
      )
      .bind(ctx.now, ...rowChunk.flatMap((row) => [row.id, row.version, newQrToken()])),
    conflictGuard(ctx.db, rowChunk.length),
  ])
}

/**
 * R20–R22: freezes the official list in one batch. Hệ phái: approved
 * registrations of `da_nhan` org lists become `official` (with a QR token),
 * other approved ones `not_official`. Giáo đoàn: every approved registration
 * is official. No undo.
 */
async function finalize(ctx: DataContext, input: { retreatId: string }): Promise<FinalizeResult> {
  const { db, caller } = ctx
  const stored = await readRetreat(db, input.retreatId)
  const { retreat } = stored
  authorize(
    retreat.type === 'he_phai' ? canDecideOrgList(caller, retreat) : canManageRetreat(caller, retreat),
  )
  const [approved, acceptedOrgs, pending] = await Promise.all([
    selectAll<ApprovedRow>(
      db,
      `SELECT id, version, org_unit_id FROM retreat_registrations WHERE retreat_id = ? AND status = 'approved'`,
      [input.retreatId],
    ),
    selectAll<{ org_unit_id: string }>(
      db,
      `SELECT org_unit_id FROM retreat_org_lists WHERE retreat_id = ? AND status = 'da_nhan' ORDER BY org_unit_id`,
      [input.retreatId],
    ),
    selectFirst<{ n: number }>(
      db,
      `SELECT COUNT(*) AS n FROM retreat_registrations WHERE retreat_id = ? AND status = 'pending'`,
      [input.retreatId],
    ),
  ])
  if (retreat.type === 'he_phai') {
    assertCanFinalizeHePhai({ retreat, acceptedListCount: acceptedOrgs.length })
  } else {
    assertCanFinalizeGiaoDoan({ retreat, hasPending: (pending?.n ?? 0) > 0 })
  }

  const accepted = new Set(acceptedOrgs.map((row) => row.org_unit_id))
  const isOfficial = (row: ApprovedRow) => retreat.type === 'giao_doan' || accepted.has(row.org_unit_id)
  const official = approved.filter(isOfficial)
  const notOfficial = approved.filter((row) => !isOfficial(row))
  const finalized: Retreat = { ...retreat, status: 'finalized', finalizedAt: ctx.now, updatedAt: ctx.now }

  await runBatch(db, [
    updateVersionedStatement(db, 'retreats', retreatToRow(finalized), stored.version),
    conflictGuard(db),
    // The accepted lists and the approved set must be the ones read above.
    db
      .prepare(
        `INSERT INTO write_conflicts SELECT 1 WHERE
           (SELECT COALESCE(group_concat(org_unit_id), '') FROM (
              SELECT org_unit_id FROM retreat_org_lists
              WHERE retreat_id = ? AND status = 'da_nhan' ORDER BY org_unit_id)) <> ?
           OR (SELECT COUNT(*) FROM retreat_registrations WHERE retreat_id = ? AND status = 'approved') <> ?`,
      )
      .bind(input.retreatId, [...accepted].join(','), input.retreatId, approved.length),
    ...officialStatements(ctx, official),
    ...updateVersionedRowsStatements(
      db,
      'retreat_registrations',
      { participation: 'not_official', qr_token: null, updated_at: ctx.now },
      notOfficial,
    ),
    actionInsert(ctx, {
      retreatId: input.retreatId,
      orgUnitId: null,
      action: 'finalize',
      note: null,
      data: { officialCount: official.length, notOfficialCount: notOfficial.length },
    }),
  ])
  return { retreat: finalized, officialCount: official.length, notOfficialCount: notOfficial.length }
}

// --- set room (R31, direct input) ---

async function setRoom(ctx: DataContext, input: { id: string; room: string | null }): Promise<RetreatRegistration> {
  const { db, caller } = ctx
  const row = await selectFirst<Versioned<RegistrationRow>>(
    db,
    'SELECT * FROM retreat_registrations WHERE id = ?',
    [input.id],
  )
  if (!row) throw new DomainError('NOT_FOUND', 'Registration not found')
  const registration = registrationFromRow(row)
  const { retreat } = await readRetreat(db, registration.retreatId)
  authorize(canActOnOrgPart(caller, retreat, registration.orgUnitId))
  assertCanSetRoom({
    retreat,
    registrationStatus: registration.status,
    participation: registration.participation,
  })
  const updated: RetreatRegistration = { ...registration, room: input.room, updatedAt: ctx.now }
  await runBatch(db, [
    retreatStatusGuard(db, retreat.id, ['draft', 'open', 'closed', 'finalized']),
    db
      .prepare(
        'UPDATE retreat_registrations SET room = ?, updated_at = ?, version = version + 1 WHERE id = ? AND version = ?',
      )
      .bind(input.room, ctx.now, input.id, row.version),
    conflictGuard(db),
  ])
  // Staff responses never carry the attendance QR token.
  return { ...updated, qrToken: null }
}

// --- action history (R23) ---

type ListActionsInput = { retreatId: string; cursor?: string; limit: number }

/** Newest first; a giáo đoàn admin sees their org unit's actions and the retreat-wide ones (finalize, finish). */
async function listActions(ctx: DataContext, input: ListActionsInput): Promise<ListRetreatActionsResult> {
  const { db, caller } = ctx
  const { retreat } = await readRetreat(db, input.retreatId)
  authorize(canViewRetreat(caller, retreat))
  const orgUnitId = callerOrgScope(caller)
  const filters: Filter[] = [{ sql: 'retreat_id = ?', params: [input.retreatId] }]
  if (orgUnitId !== null) {
    filters.push({ sql: '(org_unit_id IS NULL OR org_unit_id = ?)', params: [orgUnitId] })
  }
  if (input.cursor) {
    const [at, id] = decodeCursor(input.cursor)
    filters.push({ sql: '(at < ? OR (at = ? AND id < ?))', params: [at, at, id] })
  }
  const rows = await selectAll<ActionRow>(
    db,
    `SELECT * FROM retreat_actions
     WHERE ${filters.map((filter) => filter.sql).join(' AND ')}
     ORDER BY at DESC, id DESC
     LIMIT ?`,
    [...filters.flatMap((filter) => filter.params), input.limit + 1],
  )
  const page = rows.slice(0, input.limit)
  const last = page[page.length - 1]
  return {
    items: page.map(actionFromRow),
    nextCursor: rows.length > input.limit && last ? encodeCursor([last.at, last.id]) : null,
  }
}

// --- routes ---

const orgPartInput = (body: Body): OrgPartInput => ({
  retreatId: stringField(body, 'retreatId'),
  orgUnitId: stringField(body, 'orgUnitId'),
})

/** Blank stays blank so the rule reports the missing note (INVALID_INPUT). */
function parseReturnNote(body: Body): string {
  const note = body.note
  if (note != null && typeof note !== 'string') throw new DomainError('INVALID_INPUT', 'note must be a string')
  if ((note ?? '').length > MAX_RETURN_NOTE_LENGTH) {
    throw new DomainError('INVALID_INPUT', `note must be at most ${MAX_RETURN_NOTE_LENGTH} characters`)
  }
  return note ?? ''
}

/** Trimmed; blank clears the room. */
function parseRoom(body: Body): string | null {
  const room = body.room
  if (room != null && typeof room !== 'string') throw new DomainError('INVALID_INPUT', 'room must be a string')
  const trimmed = (room ?? '').trim()
  if (trimmed.length > MAX_ROOM_LENGTH) {
    throw new DomainError('INVALID_INPUT', `room must be at most ${MAX_ROOM_LENGTH} characters`)
  }
  return trimmed || null
}

export const retreatOrgListsRoutes: Record<string, DataRoute> = {
  'retreat-org-lists/list': route(
    (body): ListInput => ({
      retreatId: stringField(body, 'retreatId'),
      includeAccepted: optionalBooleanField(body, 'includeAccepted') ?? false,
      cursor: optionalStringField(body, 'cursor'),
      limit: optionalIntField(body, 'limit', { min: 1, max: MAX_PAGE_SIZE }) ?? DEFAULT_ACCEPTED_PAGE_SIZE,
    }),
    list,
  ),
  'retreat-org-lists/send': route(orgPartInput, send),
  'retreat-org-lists/accept': route(orgPartInput, accept),
  'retreat-org-lists/return': route(
    (body) => ({ ...orgPartInput(body), note: parseReturnNote(body) }),
    returnList,
  ),
  'retreats/finalize': route((body) => ({ retreatId: stringField(body, 'retreatId') }), finalize),
  'registrations/set-room': route(
    (body) => ({ id: stringField(body, 'id'), room: parseRoom(body) }),
    setRoom,
  ),
  'retreat-actions/list': route(
    (body): ListActionsInput => ({
      retreatId: stringField(body, 'retreatId'),
      cursor: optionalStringField(body, 'cursor'),
      limit: optionalIntField(body, 'limit', { min: 1, max: MAX_PAGE_SIZE }) ?? DEFAULT_ACTIONS_PAGE_SIZE,
    }),
    listActions,
  ),
}
