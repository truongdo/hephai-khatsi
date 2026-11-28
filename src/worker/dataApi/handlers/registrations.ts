import {
  canActOnOrgPart,
  canCreateRegistration,
  canReviewRegistration,
} from '#/domain/authz/registrations'
import { canWriteDirectory, isHePhaiScope, type Caller } from '#/domain/authz/caller'
import { DATA_API_MAX_IDS as MAX_IDS, DATA_API_MAX_PAGE_SIZE as MAX_PAGE_SIZE } from '#/domain/dataApiLimits'
import { DomainError } from '#/domain/errors'
import type { Retreat, RetreatDoiTuong } from '#/domain/retreat'
import { retreatEligibilityWarnings, type EligibilityWarning } from '#/domain/retreatEligibility'
import { RETREAT_ATTENDEE_ORDER_SQL, ranksForMinGiaoPham } from '#/domain/retreatAttendeeSort'
import { MISSING_GIAO_PHAM_HE_PHAI_RANK_ORDER } from '#/domain/giaoPhamHePhaiRankOrder'
import type { OrgListStatus } from '#/domain/retreatOrgList'
import { assertCanRegister, validateExtraAnswers } from '#/domain/retreatRegistrationRules'
import type { RegistrationStatus, RetreatRegistration } from '#/domain/retreatRegistration'
import { normalizeRejectionReason, retreatRegistrationId } from '#/domain/retreatRegistration'
import type { SanghaType } from '#/domain/types'
import type { DataContext } from '../context'
import {
  enumField,
  isPlainObject,
  optionalBooleanField,
  optionalEnumField,
  optionalIntField,
  optionalStringField,
  stringArrayField,
  stringField,
  type Body,
} from '../input'
import { decodeCursor, encodeCursor, eq, type Filter } from '../listPage'
import { authorize, type Versioned } from '../records'
import { route, type DataRoute } from '../route'
import { memberFromRow, type MemberRow } from '../rows/member'
import {
  registrationFromRow,
  registrationToRow,
  type RegistrationRow,
} from '../rows/registration'
import type { ColumnValue } from '../rows/rowValues'
import { retreatFromRow, type RetreatRow } from '../rows/retreat'
import {
  MAX_BOUND_PARAMS,
  chunk,
  conflictGuard,
  insertNewStatement,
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

// Staff side of the retreat registrations (phase 4): list with filters /
// sort / eligibility warnings, proxy register, review, staff cancel and
// member search for the proxy modal. The public self flow is
// `my-retreats/register` (publicRetreats.ts).

const DEFAULT_PAGE_SIZE = 25
const MAX_EXTRA_ANSWERS = 50
const MAX_QUERY_LENGTH = 100
const SEARCH_MEMBERS_DEFAULT_LIMIT = 20
const SEARCH_MEMBERS_MAX_LIMIT = 50

// --- response shapes ---

export type RegistrationListMember = {
  id: string
  phapDanh: string | null
  theDanh: string | null
  dienThoai: string | null
  sanghaType: SanghaType
  giaoPhamHePhaiRank: string | null
  thoGioiTyKheoYear: number | null
  haLap: number | null
}

export type RegistrationListItem = {
  /** `qrToken` is always null in a staff list. */
  registration: RetreatRegistration
  member: RegistrationListMember
  orgUnit: { id: string; name: string; sortOrder: number }
  /** R17: staff-only hints, never blocking. */
  warnings: EligibilityWarning[]
}

/** Counts of the retreat (and org unit filter) without the status / search / warning filters; cancelled excluded. */
export type RegistrationStats = {
  total: number
  pending: number
  approved: number
  rejected: number
}

export type RegistrationListResult = {
  items: RegistrationListItem[]
  nextCursor: string | null
  /** Present on the first page only (null when `cursor` is set). */
  stats: RegistrationStats | null
}

export type RegistrationMemberHit = RegistrationListMember & {
  orgUnitId: string
  orgUnitName: string | null
  /** The member's registration in this retreat, null when none (or cancelled). */
  registrationStatus: Exclude<RegistrationStatus, 'cancelled'> | null
}

// --- shared reads ---

type VersionedRegistration = Versioned<RegistrationRow>

async function readRetreat(db: D1Database, id: string): Promise<Retreat> {
  const row = await selectFirst<RetreatRow>(db, 'SELECT * FROM retreats WHERE id = ?', [id])
  if (!row) throw new DomainError('NOT_FOUND', 'Retreat not found')
  return retreatFromRow(row)
}

async function readRegistrationRow(db: D1Database, id: string): Promise<VersionedRegistration | null> {
  return selectFirst<VersionedRegistration>(db, 'SELECT * FROM retreat_registrations WHERE id = ?', [id])
}

async function readOrgListStatus(
  db: D1Database,
  retreatId: string,
  orgUnitId: string,
): Promise<OrgListStatus | null> {
  const row = await selectFirst<{ status: OrgListStatus }>(
    db,
    'SELECT status FROM retreat_org_lists WHERE retreat_id = ? AND org_unit_id = ?',
    [retreatId, orgUnitId],
  )
  return row?.status ?? null
}

// R14, R15: once the org part's list is sent (or accepted) its registrations
// are frozen. A missing org list row is `chua_gui`.

const orgListLockedError = () =>
  new DomainError('INVALID_STATUS', 'Org list already sent; registrations are frozen for this org unit')

/** Aborts the batch (CONFLICT) when the list was sent after it was read, so a write never lands behind the lock. */
function orgListLockGuard(db: D1Database, retreatId: string, orgUnitId: string): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO write_conflicts
       SELECT 1 WHERE EXISTS (
         SELECT 1 FROM retreat_org_lists
         WHERE retreat_id = ? AND org_unit_id = ? AND status IN ('da_gui', 'da_nhan'))`,
    )
    .bind(retreatId, orgUnitId)
}

/** R5, R22: finalize freezes the attendee list (a giáo đoàn retreat has no org list lock). */
function assertAttendeesEditable(retreat: Retreat): void {
  if (retreat.status === 'finalized' || retreat.status === 'finished') {
    throw new DomainError('INVALID_STATUS', 'Retreat is finalized; registrations are frozen')
  }
}

/** `retreatId|orgUnitId` of the org parts whose list is sent or accepted, among these retreats. */
async function lockedOrgParts(db: D1Database, retreatIds: readonly string[]): Promise<Set<string>> {
  const locked = new Set<string>()
  for (const idChunk of chunk(retreatIds, MAX_BOUND_PARAMS)) {
    const rows = await selectAll<{ retreat_id: string; org_unit_id: string }>(
      db,
      `SELECT retreat_id, org_unit_id FROM retreat_org_lists
       WHERE retreat_id IN (${placeholders(idChunk.length)}) AND status IN ('da_gui', 'da_nhan')`,
      idChunk,
    )
    for (const row of rows) locked.add(`${row.retreat_id}|${row.org_unit_id}`)
  }
  return locked
}

/**
 * The org unit a list / search is limited to (AC18): the requested one if the
 * caller may act on it; a giáo đoàn admin is forced to their own; null = every
 * org unit (hệ phái scope only).
 */
function scopeOrgUnit(caller: Caller, retreat: Retreat, requested: string | undefined): string | null {
  authorize(canWriteDirectory(caller))
  const orgUnitId = requested ?? (isHePhaiScope(caller) ? null : (caller?.claims?.orgUnitId ?? null))
  if (orgUnitId === null) {
    authorize(isHePhaiScope(caller))
    return null
  }
  authorize(canActOnOrgPart(caller, retreat, orgUnitId))
  return orgUnitId
}

// --- member matching (list `q` and proxy search) ---

const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&')

/** Pháp danh / thế danh contain `q`; digits in `q` also match the phone (and the CCCD for the proxy search). */
function memberQueryFilter(q: string, matchCccd: boolean): Filter {
  const clauses = [
    `json_extract(m.data, '$.phapDanh') LIKE ? ESCAPE '\\'`,
    `json_extract(m.data, '$.theDanh') LIKE ? ESCAPE '\\'`,
  ]
  const like = `%${escapeLike(q)}%`
  const params: ColumnValue[] = [like, like]
  if (/^[\d\s.+-]+$/.test(q)) {
    const digits = q.replace(/\D/g, '')
    const national = digits.startsWith('84') && digits.length >= 11 ? `0${digits.slice(2)}` : digits
    if (national.length >= 3) {
      clauses.push(`m.phone LIKE ? ESCAPE '\\'`)
      params.push(`%${national}%`)
    }
    if (matchCccd && digits.length >= 4) {
      clauses.push(`m.cccd LIKE ? ESCAPE '\\'`)
      params.push(`%${digits}%`)
    }
  }
  return { sql: `(${clauses.join(' OR ')})`, params }
}

const SANGHA_TYPES: readonly SanghaType[] = ['tang', 'ni']

/**
 * SQL form of `retreatEligibilityWarnings(doiTuong, member).length > 0`
 * (`warningsOnly`): the D1 test checks both agree.
 */
function eligibilityWarningFilter(doiTuong: RetreatDoiTuong): Filter {
  const clauses: string[] = []
  const params: ColumnValue[] = []
  if (doiTuong.gioiBo !== 'both') {
    clauses.push('m.sangha_type <> ?')
    params.push(doiTuong.gioiBo)
  }
  if (doiTuong.minGiaoPham != null) {
    // A missing rank is not in any list, so it warns too (missing_giao_pham_or_ha_lap).
    const bySangha = SANGHA_TYPES.map((sangha) => {
      const ranks = ranksForMinGiaoPham(doiTuong.minGiaoPham!, sangha)
      params.push(sangha, ...ranks)
      return `(m.sangha_type = ? AND COALESCE(trim(m.giao_pham_he_phai_rank), '') NOT IN (${placeholders(ranks.length)}))`
    })
    clauses.push(`(${bySangha.join(' OR ')})`)
  }
  if (doiTuong.minHaLap != null) {
    clauses.push(
      `(COALESCE(json_type(m.data, '$.haLap'), 'null') NOT IN ('integer', 'real') OR json_extract(m.data, '$.haLap') < ?)`,
    )
    params.push(doiTuong.minHaLap)
  }
  return { sql: clauses.length > 0 ? `(${clauses.join(' OR ')})` : '0', params }
}

// --- list ---

type OrderKey = { sql: string; dir: 'ASC' | 'DESC' }

const LIST_SORTS = [
  'phapDanh',
  'theDanh',
  'dienThoai',
  'orgUnit',
  'giaoPham',
  'thoGioiTyKheo',
  'haLap',
  'status',
  'createdAt',
] as const
type ListSort = (typeof LIST_SORTS)[number]

const PHAP_DANH_KEY = `COALESCE(json_extract(m.data, '$.phapDanh'), '') COLLATE NOCASE`

/** R24 default order as keyset keys (non-null expressions); mirrors RETREAT_ATTENDEE_ORDER_SQL, ties by `r.id`. */
const DEFAULT_ORDER_KEYS: OrderKey[] = [
  { sql: 'o.sort_order', dir: 'ASC' },
  { sql: `COALESCE(m.giao_pham_he_phai_rank_order, ${MISSING_GIAO_PHAM_HE_PHAI_RANK_ORDER})`, dir: 'ASC' },
  { sql: 'CASE WHEN m.tho_gioi_ty_kheo_year IS NULL THEN 1 ELSE 0 END', dir: 'ASC' },
  { sql: 'COALESCE(m.tho_gioi_ty_kheo_year, 0)', dir: 'ASC' },
  { sql: `CASE WHEN m.sap_xep_ha_lap IS NULL OR m.sap_xep_ha_lap = '' THEN 1 ELSE 0 END`, dir: 'ASC' },
  { sql: `COALESCE(m.sap_xep_ha_lap, '')`, dir: 'DESC' },
  { sql: PHAP_DANH_KEY, dir: 'ASC' },
]

/** R25: one column, ties by id; missing values sort last when ascending. */
const SORT_COLUMN_SQL: Record<ListSort, string> = {
  phapDanh: PHAP_DANH_KEY,
  theDanh: `COALESCE(json_extract(m.data, '$.theDanh'), '') COLLATE NOCASE`,
  dienThoai: `COALESCE(m.phone, '')`,
  orgUnit: 'o.sort_order',
  giaoPham: `COALESCE(m.giao_pham_he_phai_rank_order, ${MISSING_GIAO_PHAM_HE_PHAI_RANK_ORDER})`,
  thoGioiTyKheo: 'COALESCE(m.tho_gioi_ty_kheo_year, 9999)',
  haLap: `COALESCE(json_extract(m.data, '$.haLap'), -1)`,
  status: 'r.status',
  createdAt: 'r.created_at',
}

type ListOrder = { keys: OrderKey[]; idDir: 'ASC' | 'DESC'; orderBySql: string }

export function listOrder(sort: ListSort | undefined, sortDir: 'asc' | 'desc'): ListOrder {
  if (sort === undefined) {
    return { keys: DEFAULT_ORDER_KEYS, idDir: 'ASC', orderBySql: RETREAT_ATTENDEE_ORDER_SQL }
  }
  const dir = sortDir === 'asc' ? 'ASC' : 'DESC'
  const sql = SORT_COLUMN_SQL[sort]
  return { keys: [{ sql, dir }], idDir: dir, orderBySql: `${sql} ${dir}, r.id ${dir}` }
}

/** Rows after the cursor row in the order: (k0 > ?) OR (k0 = ? AND k1 > ?) OR … with each key's direction. */
export function keysetFilter(order: ListOrder, cursor: string): Filter {
  const [encodedValues, lastId] = decodeCursor(cursor)
  let values: unknown
  try {
    values = JSON.parse(String(encodedValues))
  } catch {
    values = null
  }
  if (
    !Array.isArray(values) ||
    values.length !== order.keys.length ||
    !values.every((value) => typeof value === 'string' || typeof value === 'number')
  ) {
    throw new DomainError('INVALID_INPUT', 'cursor is invalid')
  }
  const keys = [...order.keys.map((key) => ({ ...key, sql: `(${key.sql})` })), { sql: 'r.id', dir: order.idDir }]
  const cursorValues = [...(values as ColumnValue[]), lastId]
  const branches = keys.map((key, i) => {
    const ties = keys.slice(0, i).map((tied) => `${tied.sql} = ?`)
    return `(${[...ties, `${key.sql} ${key.dir === 'ASC' ? '>' : '<'} ?`].join(' AND ')})`
  })
  return {
    sql: `(${branches.join(' OR ')})`,
    params: keys.flatMap((_, i) => cursorValues.slice(0, i + 1)),
  }
}

type ListInput = {
  retreatId: string
  orgUnitId?: string
  status?: Exclude<RegistrationStatus, 'cancelled'>
  warningsOnly: boolean
  q?: string
  sort?: ListSort
  sortDir: 'asc' | 'desc'
  limit: number
  cursor?: string
}

type ListRow = RegistrationRow & {
  m_id: string
  m_sangha_type: SanghaType
  m_rank: string | null
  m_year: number | null
  m_phap_danh: string | null
  m_the_danh: string | null
  m_dien_thoai: string | null
  m_ha_lap: number | null
  o_name: string
  o_sort_order: number
  [key: `k${number}`]: ColumnValue
}

const LIST_MEMBER_COLUMNS = `
  m.id AS m_id, m.sangha_type AS m_sangha_type, m.giao_pham_he_phai_rank AS m_rank,
  m.tho_gioi_ty_kheo_year AS m_year,
  json_extract(m.data, '$.phapDanh') AS m_phap_danh,
  json_extract(m.data, '$.theDanh') AS m_the_danh,
  json_extract(m.data, '$.dienThoai') AS m_dien_thoai,
  json_extract(m.data, '$.haLap') AS m_ha_lap`

function toListItem(row: ListRow, doiTuong: RetreatDoiTuong): RegistrationListItem {
  const member: RegistrationListMember = {
    id: row.m_id,
    phapDanh: row.m_phap_danh ?? null,
    theDanh: row.m_the_danh ?? null,
    dienThoai: row.m_dien_thoai ?? null,
    sanghaType: row.m_sangha_type,
    giaoPhamHePhaiRank: row.m_rank,
    thoGioiTyKheoYear: row.m_year,
    haLap: row.m_ha_lap ?? null,
  }
  return {
    registration: { ...registrationFromRow(row), qrToken: null },
    member,
    orgUnit: { id: row.org_unit_id, name: row.o_name, sortOrder: row.o_sort_order },
    warnings: retreatEligibilityWarnings(doiTuong, {
      sanghaType: member.sanghaType,
      giaoPhamHePhaiRank: member.giaoPhamHePhaiRank,
      haLap: member.haLap,
    }),
  }
}

async function readStats(db: D1Database, retreatId: string, orgUnitId: string | null): Promise<RegistrationStats> {
  const rows = await selectAll<{ status: RegistrationStatus; n: number }>(
    db,
    `SELECT status, COUNT(*) AS n FROM retreat_registrations
     WHERE retreat_id = ? ${orgUnitId === null ? '' : 'AND org_unit_id = ?'} AND status <> 'cancelled'
     GROUP BY status`,
    orgUnitId === null ? [retreatId] : [retreatId, orgUnitId],
  )
  const count = (status: RegistrationStatus) => rows.find((row) => row.status === status)?.n ?? 0
  const pending = count('pending')
  const approved = count('approved')
  const rejected = count('rejected')
  return { total: pending + approved + rejected, pending, approved, rejected }
}

/** One join (registration + member + org unit) per page; cancelled registrations are not listed. */
async function list(ctx: DataContext, input: ListInput): Promise<RegistrationListResult> {
  const { db, caller } = ctx
  authorize(canWriteDirectory(caller))
  const retreat = await readRetreat(db, input.retreatId)
  const orgUnitId = scopeOrgUnit(caller, retreat, input.orgUnitId)

  const order = listOrder(input.sort, input.sortDir)
  const filters: Filter[] = [
    { sql: `r.retreat_id = ? AND r.status <> 'cancelled'`, params: [input.retreatId] },
  ]
  if (orgUnitId !== null) filters.push({ sql: 'r.org_unit_id = ?', params: [orgUnitId] })
  const status = eq('r.status', input.status)
  if (status) filters.push(status)
  if (input.q) filters.push(memberQueryFilter(input.q, false))
  if (input.warningsOnly) filters.push(eligibilityWarningFilter(retreat.doiTuong))
  if (input.cursor) filters.push(keysetFilter(order, input.cursor))

  const keyColumns = order.keys.map((key, i) => `(${key.sql}) AS k${i}`).join(', ')
  // Stats are for the strip on the first page only; later pages skip the aggregate.
  const rowsPromise = selectAll<ListRow>(
    db,
    `SELECT r.*, ${LIST_MEMBER_COLUMNS}, o.name AS o_name, o.sort_order AS o_sort_order, ${keyColumns}
     FROM retreat_registrations r
     JOIN members m ON m.id = r.member_id
     JOIN org_units o ON o.id = r.org_unit_id
     WHERE ${filters.map((filter) => filter.sql).join(' AND ')}
     ORDER BY ${order.orderBySql}
     LIMIT ?`,
    [...filters.flatMap((filter) => filter.params), input.limit + 1],
  )
  const [rows, stats] = input.cursor
    ? [await rowsPromise, null]
    : await Promise.all([rowsPromise, readStats(db, input.retreatId, orgUnitId)])

  const page = rows.slice(0, input.limit)
  const last = page[page.length - 1]
  const nextCursor =
    rows.length > input.limit && last
      ? encodeCursor([JSON.stringify(order.keys.map((_, i) => last[`k${i}`])), last.id])
      : null
  return { items: page.map((row) => toListItem(row, retreat.doiTuong)), nextCursor, stats }
}

// --- search members (proxy modal) ---

type SearchMembersInput = { retreatId: string; q: string; orgUnitId?: string; limit: number }

type SearchRow = {
  id: string
  org_unit_id: string
  org_unit_name: string | null
  sangha_type: SanghaType
  giao_pham_he_phai_rank: string | null
  tho_gioi_ty_kheo_year: number | null
  phap_danh: string | null
  the_danh: string | null
  dien_thoai: string | null
  ha_lap: number | null
  registration_status: Exclude<RegistrationStatus, 'cancelled'> | null
}

/** Org units whose members the retreat takes (R10), narrowed to `orgUnitId`; null when none can match. */
function retreatMemberScope(retreat: Retreat, orgUnitId: string | null): Filter | null {
  const inScope: 'all' | string[] =
    retreat.type === 'giao_doan'
      ? retreat.orgUnitId === null
        ? []
        : [retreat.orgUnitId]
      : retreat.participatingOrgUnitIds
  if (orgUnitId !== null) {
    return inScope === 'all' || inScope.includes(orgUnitId)
      ? { sql: 'm.org_unit_id = ?', params: [orgUnitId] }
      : null
  }
  if (inScope === 'all') return { sql: 'm.org_unit_id IN (SELECT id FROM org_units)', params: [] }
  if (inScope.length === 0) return null
  return { sql: `m.org_unit_id IN (${placeholders(inScope.length)})`, params: inScope }
}

/** R11: members of the retreat's scope within the org units the caller may act on; one query. */
async function searchMembers(ctx: DataContext, input: SearchMembersInput): Promise<{ items: RegistrationMemberHit[] }> {
  const { db, caller } = ctx
  authorize(canWriteDirectory(caller))
  const retreat = await readRetreat(db, input.retreatId)
  const orgUnitId = scopeOrgUnit(caller, retreat, input.orgUnitId)
  const scope = retreatMemberScope(retreat, orgUnitId)
  if (!scope) return { items: [] }

  const match = memberQueryFilter(input.q, true)
  const rows = await selectAll<SearchRow>(
    db,
    `SELECT m.id, m.org_unit_id, m.org_unit_name, m.sangha_type, m.giao_pham_he_phai_rank,
            m.tho_gioi_ty_kheo_year,
            json_extract(m.data, '$.phapDanh') AS phap_danh,
            json_extract(m.data, '$.theDanh') AS the_danh,
            json_extract(m.data, '$.dienThoai') AS dien_thoai,
            json_extract(m.data, '$.haLap') AS ha_lap,
            CASE WHEN r.status = 'cancelled' THEN NULL ELSE r.status END AS registration_status
     FROM members m
     LEFT JOIN retreat_registrations r ON r.id = ? || '_' || m.id
     WHERE ${scope.sql} AND ${match.sql}
     ORDER BY ${PHAP_DANH_KEY}, m.id
     LIMIT ?`,
    [input.retreatId, ...scope.params, ...match.params, input.limit],
  )
  return {
    items: rows.map((row) => ({
      id: row.id,
      phapDanh: row.phap_danh,
      theDanh: row.the_danh,
      dienThoai: row.dien_thoai,
      sanghaType: row.sangha_type,
      giaoPhamHePhaiRank: row.giao_pham_he_phai_rank,
      thoGioiTyKheoYear: row.tho_gioi_ty_kheo_year,
      haLap: row.ha_lap,
      orgUnitId: row.org_unit_id,
      orgUnitName: row.org_unit_name,
      registrationStatus: row.registration_status,
    })),
  }
}

// --- create (proxy) ---

type CreateInput = {
  retreatId: string
  memberId: string
  extraAnswers: Record<string, string | number | boolean>
}

/** R11: staff registers a member of their org part; the member's profile is not edited. */
async function create(ctx: DataContext, input: CreateInput): Promise<RetreatRegistration> {
  const { db, caller } = ctx
  if (!caller) throw new DomainError('UNAUTHORIZED', 'Proxy registration requires authentication')
  const retreat = await readRetreat(db, input.retreatId)
  const memberRow = await selectFirst<MemberRow>(db, 'SELECT * FROM members WHERE id = ?', [input.memberId])
  if (!memberRow) throw new DomainError('NOT_FOUND', 'Member not found')
  const member = memberFromRow(memberRow)
  authorize(canActOnOrgPart(caller, retreat, member.orgUnitId))

  const id = retreatRegistrationId(input.retreatId, input.memberId)
  const existing = await readRegistrationRow(db, id)
  assertCanRegister({
    retreat,
    member,
    orgListStatus: await readOrgListStatus(db, input.retreatId, member.orgUnitId),
    existing,
    via: 'proxy',
    nowIso: ctx.now,
  })
  validateExtraAnswers(retreat.extraFields, input.extraAnswers)

  const registration: RetreatRegistration = {
    id,
    retreatId: input.retreatId,
    memberId: input.memberId,
    // A hệ phái retreat has no org unit: the registration belongs to the member's.
    orgUnitId: member.orgUnitId,
    registeredVia: 'proxy',
    registeredBy: caller.uid,
    extraAnswers: input.extraAnswers,
    status: 'pending',
    rejectionReason: null,
    approvedBy: null,
    approvedAt: null,
    participation: null,
    room: null,
    qrToken: null,
    withdrawReason: null,
    cancelledBy: null,
    cancelledAt: null,
    // A cancelled registration is registered again in place (same id).
    createdAt: existing?.created_at ?? ctx.now,
    updatedAt: ctx.now,
  }
  authorize(canCreateRegistration(caller, registration))
  await runBatch(db, [
    orgListLockGuard(db, registration.retreatId, registration.orgUnitId),
    existing
      ? updateVersionedStatement(db, 'retreat_registrations', registrationToRow(registration), existing.version)
      : insertNewStatement(db, 'retreat_registrations', registrationToRow(registration)),
    conflictGuard(db),
  ])
  return registration
}

// --- review ---

type ReviewStatus = 'pending' | 'approved' | 'rejected'

type ReviewInput = {
  ids: string[]
  status: ReviewStatus
  rejectionReason: string | null
}

/**
 * Approves, rejects or resets to pending (R15) any non-cancelled registrations
 * of org parts whose list is not yet sent; all or none are written.
 */
async function review(ctx: DataContext, input: ReviewInput): Promise<RetreatRegistration[]> {
  const { db, caller } = ctx
  authorize(canWriteDirectory(caller))
  const rows = await selectByIds<VersionedRegistration>(db, 'retreat_registrations', input.ids)
  if (rows.length !== new Set(input.ids).size) {
    throw new DomainError('NOT_FOUND', 'Registration not found')
  }
  const retreatIds = [...new Set(rows.map((row) => row.retreat_id))]
  const retreats = new Map(
    (await selectByIds<RetreatRow>(db, 'retreats', retreatIds)).map((row) => [row.id, retreatFromRow(row)]),
  )
  const locked = await lockedOrgParts(db, retreatIds)

  const reviewed = input.status === 'pending'
    ? { approvedBy: null, approvedAt: null, rejectionReason: null }
    : {
        approvedBy: caller?.uid ?? null,
        approvedAt: ctx.now,
        rejectionReason: input.status === 'rejected' ? input.rejectionReason : null,
      }
  const after = new Map<string, RetreatRegistration>()
  for (const row of rows) {
    const before = registrationFromRow(row)
    const retreat = retreats.get(row.retreat_id)
    if (!retreat) throw new DomainError('NOT_FOUND', 'Retreat not found')
    authorize(canActOnOrgPart(caller, retreat, before.orgUnitId))
    assertAttendeesEditable(retreat)
    if (before.status === 'cancelled') {
      throw new DomainError('INVALID_STATUS', 'A cancelled registration cannot be reviewed')
    }
    if (locked.has(`${row.retreat_id}|${row.org_unit_id}`)) throw orgListLockedError()
    const next: RetreatRegistration = { ...before, ...reviewed, status: input.status, updatedAt: ctx.now }
    authorize(canReviewRegistration(caller, retreat, before, next))
    after.set(row.id, next)
  }

  const guards = [...new Set(rows.map((row) => `${row.retreat_id}|${row.org_unit_id}`))].map((key) => {
    const [retreatId, orgUnitId] = key.split('|') as [string, string]
    return orgListLockGuard(db, retreatId, orgUnitId)
  })
  // Review fields are all columns, so one UPDATE per chunk sets them.
  await runBatch(db, [
    ...guards,
    ...updateVersionedRowsStatements(
      db,
      'retreat_registrations',
      {
        status: input.status,
        approved_by: reviewed.approvedBy,
        approved_at: reviewed.approvedAt,
        rejection_reason: reviewed.rejectionReason,
        updated_at: ctx.now,
      },
      rows,
    ),
  ])
  return input.ids.map((id) => after.get(id)!)
}

// --- cancel (staff, R14) ---

/** Staff cancels one registration of their org part before its list is sent; recorded in `retreat_actions`. */
async function cancel(ctx: DataContext, input: { id: string }): Promise<RetreatRegistration> {
  const { db, caller } = ctx
  authorize(canWriteDirectory(caller))
  const row = await readRegistrationRow(db, input.id)
  if (!row) throw new DomainError('NOT_FOUND', 'Registration not found')
  const registration = registrationFromRow(row)
  const retreat = await readRetreat(db, registration.retreatId)
  authorize(canActOnOrgPart(caller, retreat, registration.orgUnitId))
  assertAttendeesEditable(retreat)
  if (registration.status === 'cancelled') {
    throw new DomainError('INVALID_STATUS', 'Registration is already cancelled')
  }
  const orgListStatus = await readOrgListStatus(db, registration.retreatId, registration.orgUnitId)
  if (orgListStatus === 'da_gui' || orgListStatus === 'da_nhan') throw orgListLockedError()

  const cancelled: RetreatRegistration = {
    ...registration,
    status: 'cancelled',
    cancelledBy: caller?.uid ?? null,
    cancelledAt: ctx.now,
    updatedAt: ctx.now,
  }
  await runBatch(db, [
    orgListLockGuard(db, registration.retreatId, registration.orgUnitId),
    updateVersionedStatement(db, 'retreat_registrations', registrationToRow(cancelled), row.version),
    conflictGuard(db),
    insertStatement(db, 'retreat_actions', {
      id: newRecordId(),
      retreat_id: registration.retreatId,
      org_unit_id: registration.orgUnitId,
      action: 'cancel_registration',
      actor: caller?.uid ?? '',
      at: ctx.now,
      note: null,
      data: JSON.stringify({ registrationId: registration.id }),
    }),
  ])
  return cancelled
}

async function getById(ctx: DataContext, input: { id: string }): Promise<RetreatRegistration | null> {
  const row = await readRegistrationRow(ctx.db, input.id)
  return row ? registrationFromRow(row) : null
}

// --- routes ---

function parseExtraAnswers(body: Body): Record<string, string | number | boolean> {
  const raw = body.extraAnswers
  if (raw === undefined) return {}
  if (!isPlainObject(raw)) throw new DomainError('INVALID_INPUT', 'extraAnswers must be an object')
  const entries = Object.entries(raw)
  if (
    entries.length > MAX_EXTRA_ANSWERS ||
    !entries.every(([, value]) => ['string', 'number', 'boolean'].includes(typeof value))
  ) {
    throw new DomainError('INVALID_INPUT', 'extraAnswers must map field keys to strings, numbers or booleans')
  }
  return raw as Record<string, string | number | boolean>
}

/** Free text, possibly blank (blank means no reason). */
function parseRejectionReason(body: Body): string | null {
  const reason = body.rejectionReason
  if (reason != null && typeof reason !== 'string') {
    throw new DomainError('INVALID_INPUT', 'rejectionReason must be a string')
  }
  return normalizeRejectionReason(reason)
}

function parseQuery(body: Body, minLength: number): string | undefined {
  const q = optionalStringField(body, 'q')?.trim()
  if (q === undefined || q.length === 0) {
    if (minLength > 0) throw new DomainError('INVALID_INPUT', 'q must be a non-empty string')
    return undefined
  }
  if (q.length < minLength || q.length > MAX_QUERY_LENGTH) {
    throw new DomainError('INVALID_INPUT', `q must be ${minLength} to ${MAX_QUERY_LENGTH} characters`)
  }
  return q
}

export const registrationRoutes: Record<string, DataRoute> = {
  'registrations/get': route((body) => ({ id: stringField(body, 'id') }), getById),
  'registrations/list': route(
    (body): ListInput => ({
      retreatId: stringField(body, 'retreatId'),
      orgUnitId: optionalStringField(body, 'orgUnitId'),
      status: optionalEnumField(body, 'status', ['pending', 'approved', 'rejected'] as const),
      warningsOnly: optionalBooleanField(body, 'warningsOnly') ?? false,
      q: parseQuery(body, 0),
      sort: optionalEnumField(body, 'sort', LIST_SORTS),
      sortDir: optionalEnumField(body, 'sortDir', ['asc', 'desc'] as const) ?? 'asc',
      limit: optionalIntField(body, 'limit', { min: 1, max: MAX_PAGE_SIZE }) ?? DEFAULT_PAGE_SIZE,
      cursor: optionalStringField(body, 'cursor'),
    }),
    list,
  ),
  'registrations/search-members': route(
    (body): SearchMembersInput => ({
      retreatId: stringField(body, 'retreatId'),
      q: parseQuery(body, 2)!,
      orgUnitId: optionalStringField(body, 'orgUnitId'),
      limit:
        optionalIntField(body, 'limit', { min: 1, max: SEARCH_MEMBERS_MAX_LIMIT }) ?? SEARCH_MEMBERS_DEFAULT_LIMIT,
    }),
    searchMembers,
  ),
  'registrations/create': route((body): CreateInput => {
    // Self registration is `my-retreats/register`; this route is staff proxy only.
    if (optionalEnumField(body, 'registeredVia', ['self', 'proxy'] as const) === 'self') {
      throw new DomainError('INVALID_INPUT', 'registrations/create is for proxy registration only')
    }
    return {
      retreatId: stringField(body, 'retreatId'),
      memberId: stringField(body, 'memberId'),
      extraAnswers: parseExtraAnswers(body),
    }
  }, create),
  'registrations/review': route(
    (body): ReviewInput => ({
      ids: stringArrayField(body, 'ids', MAX_IDS),
      status: enumField(body, 'status', ['pending', 'approved', 'rejected'] as const),
      rejectionReason: parseRejectionReason(body),
    }),
    review,
  ),
  'registrations/cancel': route((body) => ({ id: stringField(body, 'id') }), cancel),
}
