import { isGiaoDoanAdmin, isHePhaiScope } from '#/domain/authz/caller'
import {
  canCreateRetreat,
  canDeleteRetreat,
  canListRetreats,
  canManageRetreat,
  canUpdateRetreat,
  canViewRetreat,
} from '#/domain/authz/retreats'
import { DATA_API_MAX_IDS as MAX_IDS } from '#/domain/dataApiLimits'
import { DomainError } from '#/domain/errors'
import { isoToGmt7Date } from '#/domain/gmt7Date'
import { normalizeEmail } from '#/domain/gmail'
import {
  DEFAULT_RETREAT_CERTIFICATE,
  DEFAULT_RETREAT_DOI_TUONG,
  RETREAT_LOAI_VALUES,
  RETREAT_STATUSES,
  type QuyenDangKy,
  type Retreat,
  type RetreatCertificate,
  type RetreatDoiTuong,
  type RetreatExtraField,
  type RetreatExtraFieldKind,
  type RetreatLoai,
  type RetreatMinGiaoPham,
  type RetreatStatus,
  type RetreatType,
  type RetreatWritableFields,
} from '#/domain/retreat'
import {
  addedFiles,
  droppedFiles,
  foreignRetreatFiles,
  retreatCertificateFilePaths,
  retreatFolder,
} from '#/domain/recordFiles'
import { assertExtraFieldsEditable, assertRetreatFormFields } from '#/domain/retreatFormValidation'
import type { RetreatSession, RetreatSessionBuoi } from '#/domain/retreatSession'
import { assertSessionSchedule } from '#/domain/retreatSessionSchedule'
import type { AdminListPage, RetreatAdminListItem } from '#/repositories/adminListTypes'
import type { RetreatStaffMember } from '#/repositories/retreatRepo'
import type { DataContext } from '../context'
import {
  enumField,
  isPlainObject,
  nullableStringField,
  objectField,
  optionalBooleanField,
  optionalEnumField,
  optionalIntField,
  optionalObjectField,
  optionalStringField,
  stringField,
  stringArrayField,
  type Body,
} from '../input'
import { eq, listPage, type Filter } from '../listPage'
import { authorize, requireOwnUploadedFiles, type Versioned } from '../records'
import { route, type DataRoute } from '../route'
import { retreatFromRow, retreatToRow, type RetreatRow } from '../rows/retreat'
import {
  retreatSessionFromRow,
  retreatSessionToRow,
  type RetreatSessionRow,
} from '../rows/retreatSession'
import { retreatStaffFromRow, type RetreatStaffRow } from '../rows/retreatStaff'
import {
  chunk,
  conflictGuard,
  deleteVersionedRowsStatements,
  deleteVersionedStatement,
  insertNewStatement,
  MAX_BOUND_PARAMS,
  newRecordId,
  placeholders,
  runBatch,
  selectAll,
  selectByIds,
  selectFirst,
  updateVersionedStatement,
  VERSIONED_IDS_PER_STATEMENT,
} from '../sql'

// Ports of the RetreatStore methods of src/repositories/retreatRepo.ts.

// Only open / close go through `retreats/set-status` for now; finalize and finish need their own steps.
const SET_STATUS_VALUES: readonly RetreatStatus[] = ['draft', 'open', 'closed']
const RETREAT_TYPES: readonly RetreatType[] = ['giao_doan', 'he_phai']
const SESSION_BUOI: readonly RetreatSessionBuoi[] = ['sang', 'chieu', 'toi', 'khac']
const QUYEN_DANG_KY: readonly QuyenDangKy[] = ['tu_dang_ky', 'proxy_only', 'both']
const MAX_SESSIONS = 200
const MAX_EMAIL_LENGTH = 254
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const SESSION_COLUMNS: ReadonlyArray<keyof RetreatSessionRow> = [
  'id',
  'retreat_id',
  'date',
  'buoi',
  'start_time',
  'end_time',
  'noi_dung',
]
/** Rows per multi-row `retreat_sessions` insert, under MAX_BOUND_PARAMS. */
const SESSION_ROWS_PER_INSERT = Math.floor(MAX_BOUND_PARAMS / SESSION_COLUMNS.length)
const DEFAULT_PAGE_SIZE = 25
const MAX_PAGE_SIZE = 100
const MAX_EXTRA_FIELDS = 50
const MAX_PARTICIPATING_ORG_UNITS = 200
const EXTRA_FIELD_KINDS: readonly RetreatExtraFieldKind[] = [
  'short_text',
  'paragraph',
  'number',
  'date',
  'boolean',
  'single_choice',
]
const GIOI_BO_VALUES: readonly RetreatDoiTuong['gioiBo'][] = ['both', 'tang', 'ni']
const MIN_GIAO_PHAM_VALUES: readonly RetreatMinGiaoPham[] = ['sa_di', 'ty_kheo', 'dai_duc', 'thuong_toa']

type StoredRetreat = { retreat: Retreat; version: number }

async function readRetreat(db: D1Database, id: string): Promise<StoredRetreat | null> {
  const row = await selectFirst<Versioned<RetreatRow>>(db, 'SELECT * FROM retreats WHERE id = ?', [id])
  return row ? { retreat: retreatFromRow(row), version: row.version } : null
}

async function requireRetreat(db: D1Database, id: string): Promise<StoredRetreat> {
  const stored = await readRetreat(db, id)
  if (!stored) throw new DomainError('NOT_FOUND', 'Retreat not found')
  return stored
}

async function writeUpdate(ctx: DataContext, before: StoredRetreat, after: Retreat): Promise<void> {
  authorize(canUpdateRetreat(ctx.caller, before.retreat, after))
  const beforePaths = retreatCertificateFilePaths(before.retreat.certificate)
  const afterPaths = retreatCertificateFilePaths(after.certificate)
  await requireOwnUploadedFiles(
    ctx.files,
    foreignRetreatFiles(before.retreat.certificate, after.certificate, after.id),
    addedFiles(beforePaths, afterPaths),
  )
  await runBatch(ctx.db, [
    updateVersionedStatement(ctx.db, 'retreats', retreatToRow(after), before.version),
    conflictGuard(ctx.db),
  ])
  // A replaced signature / seal is removed once the retreat no longer points at it.
  ctx.files.deleteLater(droppedFiles(beforePaths, afterPaths, retreatFolder(after.id)))
}

/** Short code for certificate numbers (unique column; a clash fails the insert). */
function newRetreatCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(3))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function countSessions(db: D1Database, retreatId: string): Promise<number> {
  const row = await selectFirst<{ count: number }>(
    db,
    'SELECT COUNT(*) AS count FROM retreat_sessions WHERE retreat_id = ?',
    [retreatId],
  )
  return row?.count ?? 0
}

/** Extra-field keys some registration of the retreat already answered (R5). */
async function answeredExtraFieldKeys(db: D1Database, retreatId: string): Promise<Set<string>> {
  const rows = await selectAll<{ key: string }>(
    db,
    `SELECT DISTINCT answer.key AS key
     FROM retreat_registrations, json_each(retreat_registrations.data, '$.extraAnswers') AS answer
     WHERE retreat_registrations.retreat_id = ? AND trim(CAST(answer.value AS TEXT)) <> ''`,
    [retreatId],
  )
  return new Set(rows.map((row) => row.key))
}

async function create(
  ctx: DataContext,
  input: { type: RetreatType; orgUnitId: string | null; fields: RetreatWritableFields },
): Promise<Retreat> {
  if ((input.type === 'he_phai') !== (input.orgUnitId === null)) {
    throw new DomainError('INVALID_INPUT', 'orgUnitId is required for giao_doan and must be null for he_phai')
  }
  // A new retreat has no sessions yet, so its certificate must stay off.
  // Signature / seal uploads need a retreat id, so create always clears those paths.
  assertRetreatFormFields(input.fields, { sessionCount: 0 })
  const retreat: Retreat = {
    id: newRecordId(),
    type: input.type,
    orgUnitId: input.orgUnitId,
    code: newRetreatCode(),
    status: 'draft',
    finalizedAt: null,
    finishedAt: null,
    // The creator is the caller, not a body field.
    createdBy: ctx.caller?.uid ?? '',
    createdAt: ctx.now,
    updatedAt: ctx.now,
    ...input.fields,
    certificate: {
      ...input.fields.certificate,
      signatureImagePath: null,
      sealImagePath: null,
    },
  }
  authorize(canCreateRetreat(ctx.caller, retreat))
  await runBatch(ctx.db, [insertNewStatement(ctx.db, 'retreats', retreatToRow(retreat)), conflictGuard(ctx.db)])
  return retreat
}

async function update(
  ctx: DataContext,
  input: { id: string; fields: RetreatWritableFields },
): Promise<Retreat> {
  const stored = await requireRetreat(ctx.db, input.id)
  const existing = stored.retreat
  const [sessionCount, answeredKeys] = await Promise.all([
    input.fields.certificate.enabled ? countSessions(ctx.db, existing.id) : 0,
    existing.extraFields.length > 0 ? answeredExtraFieldKeys(ctx.db, existing.id) : new Set<string>(),
  ])
  assertRetreatFormFields(input.fields, { sessionCount })
  assertExtraFieldsEditable(existing.extraFields, input.fields.extraFields, answeredKeys)
  const retreat: Retreat = {
    ...existing,
    ...input.fields,
    id: existing.id,
    type: existing.type,
    orgUnitId: existing.orgUnitId,
    status: existing.status,
    createdBy: existing.createdBy,
    createdAt: existing.createdAt,
    updatedAt: ctx.now,
  }
  await writeUpdate(ctx, stored, retreat)
  return retreat
}

/** Allowed transitions are checked by authz (see `isValidStatusTransition`). */
async function setStatus(
  ctx: DataContext,
  input: { id: string; status: RetreatStatus },
): Promise<Retreat> {
  const stored = await requireRetreat(ctx.db, input.id)
  const retreat: Retreat = { ...stored.retreat, status: input.status, updatedAt: ctx.now }
  await writeUpdate(ctx, stored, retreat)
  return retreat
}

async function deleteRetreat(ctx: DataContext, input: { id: string }): Promise<{ ok: true }> {
  const stored = await readRetreat(ctx.db, input.id)
  if (!stored) return { ok: true }
  authorize(canDeleteRetreat(ctx.caller, stored.retreat))
  await runBatch(ctx.db, [
    deleteVersionedStatement(ctx.db, 'retreats', input.id, stored.version),
    conflictGuard(ctx.db),
  ])
  ctx.files.deleteLater(
    droppedFiles(retreatCertificateFilePaths(stored.retreat.certificate), [], retreatFolder(input.id)),
  )
  return { ok: true }
}

/** All or nothing: one retreat the caller cannot delete (not a draft, other org unit) refuses the lot. */
async function deleteMany(ctx: DataContext, input: { ids: string[] }): Promise<{ ok: true }> {
  const rows = await selectByIds<Versioned<RetreatRow>>(ctx.db, 'retreats', input.ids)
  const retreats = rows.map(retreatFromRow)
  for (const retreat of retreats) authorize(canDeleteRetreat(ctx.caller, retreat))
  await runBatch(ctx.db, deleteVersionedRowsStatements(ctx.db, 'retreats', rows))
  ctx.files.deleteLater(
    retreats.flatMap((retreat) =>
      droppedFiles(retreatCertificateFilePaths(retreat.certificate), [], retreatFolder(retreat.id)),
    ),
  )
  return { ok: true }
}

async function getById(ctx: DataContext, input: { id: string }): Promise<Retreat | null> {
  return (await readRetreat(ctx.db, input.id))?.retreat ?? null
}

type RegistrationCounts = { retreat_id: string; total: number; mine: number | null }

/** Non-cancelled registrations per retreat, and those of `orgUnitId`, in one query per chunk. */
async function registrationCounts(
  db: D1Database,
  retreatIds: readonly string[],
  orgUnitId: string | null,
): Promise<Map<string, RegistrationCounts>> {
  const counts = new Map<string, RegistrationCounts>()
  for (const ids of chunk(retreatIds, MAX_BOUND_PARAMS - 1)) {
    const rows = await selectAll<RegistrationCounts>(
      db,
      `SELECT retreat_id, COUNT(*) AS total, SUM(org_unit_id = ?) AS mine
       FROM retreat_registrations
       WHERE retreat_id IN (${placeholders(ids.length)}) AND status <> 'cancelled'
       GROUP BY retreat_id`,
      [orgUnitId, ...ids],
    )
    for (const row of rows) counts.set(row.retreat_id, row)
  }
  return counts
}

/**
 * Hệ phái scope lists everything (filtered as asked). A giáo đoàn admin lists
 * the hệ phái retreats (`type: 'he_phai'`) or, by default, their own org unit
 * plus every hệ phái retreat; on hệ phái rows they also get their own count.
 */
async function list(
  ctx: DataContext,
  input: {
    type?: RetreatType
    orgUnitId?: string
    loai?: RetreatLoai
    status?: RetreatStatus
    limit: number
    cursor?: string
  },
): Promise<AdminListPage<RetreatAdminListItem>> {
  const giaoDoanOrgUnitId = isGiaoDoanAdmin(ctx.caller) ? (ctx.caller?.claims?.orgUnitId ?? null) : null
  const hePhai = isHePhaiScope(ctx.caller)
  const orgUnitId = hePhai || input.type === 'he_phai' ? (input.orgUnitId ?? null) : (input.orgUnitId ?? giaoDoanOrgUnitId)
  authorize(canListRetreats(ctx.caller, { orgUnitId, type: input.type }))
  const visibility: Filter | null =
    hePhai || orgUnitId === null
      ? eq('org_unit_id', input.orgUnitId)
      : { sql: "(org_unit_id = ? OR type = 'he_phai')", params: [orgUnitId] }
  const page = await listPage<RetreatRow>(ctx.db, {
    table: 'retreats',
    filters: [eq('type', input.type), visibility, eq('loai', input.loai), eq('status', input.status)],
    sortColumn: 'start_date',
    sortDir: 'desc',
    limit: input.limit,
    cursor: input.cursor,
  })
  const counts = await registrationCounts(
    ctx.db,
    page.items.map((row) => row.id),
    giaoDoanOrgUnitId,
  )
  const items = page.items.map((row): RetreatAdminListItem => {
    const count = counts.get(row.id)
    return {
      ...retreatFromRow(row),
      registrationCount: count?.total ?? 0,
      ...(giaoDoanOrgUnitId !== null && row.type === 'he_phai' && { myOrgRegistrationCount: count?.mine ?? 0 }),
    }
  })
  return { items, nextCursor: page.nextCursor }
}

// --- sessions ---

type SessionInput = Omit<RetreatSession, 'id' | 'retreatId'> & { id?: string }

function sessionsInOrder(sessions: RetreatSession[]): RetreatSession[] {
  return sessions.sort(
    (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.id.localeCompare(b.id),
  )
}

async function readSessions(db: D1Database, retreatId: string): Promise<Array<Versioned<RetreatSessionRow>>> {
  return selectAll<Versioned<RetreatSessionRow>>(
    db,
    'SELECT * FROM retreat_sessions WHERE retreat_id = ? ORDER BY date, start_time',
    [retreatId],
  )
}

/** Sessions with attendance rows keep the attendance history, so they cannot be deleted. */
async function assertNoAttendance(db: D1Database, sessionIds: readonly string[]): Promise<void> {
  for (const ids of chunk(sessionIds, MAX_BOUND_PARAMS)) {
    const row = await selectFirst<{ session_id: string }>(
      db,
      `SELECT session_id FROM retreat_attendance WHERE session_id IN (${placeholders(ids.length)}) LIMIT 1`,
      ids,
    )
    if (row) throw new DomainError('INVALID_INPUT', `sessions: HAS_ATTENDANCE:${row.session_id}`)
  }
}

function sameSession(a: SessionInput, b: SessionInput): boolean {
  return (
    a.date === b.date &&
    a.buoi === b.buoi &&
    a.startTime === b.startTime &&
    a.endTime === b.endTime &&
    a.noiDung === b.noiDung
  )
}

/** Sessions and staff: organizers only, and a finished retreat is view-only. */
function organizerWriteAllowed(ctx: DataContext, retreat: Retreat): boolean {
  return canManageRetreat(ctx.caller, retreat) && retreat.status !== 'finished'
}

async function listSessions(ctx: DataContext, input: { retreatId: string }): Promise<RetreatSession[]> {
  const { retreat } = await requireRetreat(ctx.db, input.retreatId)
  authorize(canViewRetreat(ctx.caller, retreat))
  return (await readSessions(ctx.db, retreat.id)).map(retreatSessionFromRow)
}

/**
 * Replaces the schedule: kept ids are updated, new ones inserted, missing ones
 * deleted (never one with attendance). The retreat's version guards the whole
 * schedule against a concurrent save.
 */
async function saveSessions(
  ctx: DataContext,
  input: { retreatId: string; sessions: SessionInput[] },
): Promise<RetreatSession[]> {
  const stored = await requireRetreat(ctx.db, input.retreatId)
  const { retreat } = stored
  authorize(organizerWriteAllowed(ctx, retreat))
  assertSessionSchedule(input.sessions, retreat.thoiGianBatDau, retreat.thoiGianKetThuc)
  if (retreat.certificate.enabled && input.sessions.length === 0) {
    throw new DomainError('INVALID_INPUT', 'certificate: CERTIFICATE_NEEDS_SESSIONS')
  }

  const existing = new Map((await readSessions(ctx.db, retreat.id)).map((row) => [row.id, row]))
  // Ids already in the DB are updates; unknown / missing ids are inserts (client
  // may send a temporary UUID). Duplicate ids in the payload are rejected.
  const seenIds = new Set<string>()
  const keptIds = new Set<string>()
  for (const session of input.sessions) {
    if (session.id === undefined) continue
    if (seenIds.has(session.id)) {
      throw new DomainError('INVALID_INPUT', `sessions: DUPLICATE_ID:${session.id}`)
    }
    seenIds.add(session.id)
    if (existing.has(session.id)) keptIds.add(session.id)
  }
  const removed = [...existing.values()].filter((row) => !keptIds.has(row.id))

  // R5: after finalize only future sessions (date >= today GMT+7) may change.
  if (retreat.status === 'finalized') {
    const today = isoToGmt7Date(ctx.now)
    for (const row of removed) {
      if (row.date < today) {
        throw new DomainError('FORBIDDEN', `sessions: PAST_SESSION:${row.id}`)
      }
    }
    for (const session of input.sessions) {
      const before = session.id ? existing.get(session.id) : undefined
      const next: RetreatSession = {
        ...session,
        id: session.id ?? '',
        retreatId: retreat.id,
      }
      if (before) {
        if (before.date < today && !sameSession(next, retreatSessionFromRow(before))) {
          throw new DomainError('FORBIDDEN', `sessions: PAST_SESSION:${before.id}`)
        }
      } else if (session.date < today) {
        throw new DomainError('FORBIDDEN', `sessions: PAST_SESSION:${session.date}`)
      }
    }
  }

  await assertNoAttendance(
    ctx.db,
    removed.map((row) => row.id),
  )

  const saved = input.sessions.map(
    (session): RetreatSession => ({
      ...session,
      id: session.id ?? newRecordId(),
      retreatId: retreat.id,
    }),
  )
  const inserted = saved.filter((session) => !existing.has(session.id)).map(retreatSessionToRow)
  const changed = saved.flatMap((session) => {
    const before = existing.get(session.id)
    return before && !sameSession(session, retreatSessionFromRow(before))
      ? [{ row: retreatSessionToRow(session), version: before.version }]
      : []
  })

  await runBatch(ctx.db, [
    ctx.db
      .prepare('UPDATE retreats SET version = version + 1 WHERE id = ? AND version = ?')
      .bind(retreat.id, stored.version),
    conflictGuard(ctx.db),
    ...chunk(removed, VERSIONED_IDS_PER_STATEMENT).flatMap((rows) => [
      ctx.db
        .prepare(
          `DELETE FROM retreat_sessions
           WHERE (id, version) IN (VALUES ${rows.map(() => '(?, ?)').join(', ')})
             AND NOT EXISTS (SELECT 1 FROM retreat_attendance WHERE session_id = retreat_sessions.id)`,
        )
        .bind(...rows.flatMap((row) => [row.id, row.version])),
      conflictGuard(ctx.db, rows.length),
    ]),
    ...chunk(inserted, SESSION_ROWS_PER_INSERT).map((rows) =>
      ctx.db
        .prepare(
          `INSERT INTO retreat_sessions (${SESSION_COLUMNS.join(', ')})
           VALUES ${rows.map(() => `(${placeholders(SESSION_COLUMNS.length)})`).join(', ')}`,
        )
        .bind(...rows.flatMap((row) => SESSION_COLUMNS.map((column) => row[column]))),
    ),
    ...changed.flatMap(({ row, version }) => [
      updateVersionedStatement(ctx.db, 'retreat_sessions', row, version),
      conflictGuard(ctx.db),
    ]),
  ])
  return sessionsInOrder(saved)
}

// --- staff ---

function parseStaffEmail(body: Body): string {
  const email = normalizeEmail(stringField(body, 'email'))
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(email)) {
    throw new DomainError('INVALID_INPUT', 'email must be an email address')
  }
  return email
}

async function listStaff(ctx: DataContext, input: { retreatId: string }): Promise<RetreatStaffMember[]> {
  const { retreat } = await requireRetreat(ctx.db, input.retreatId)
  authorize(canViewRetreat(ctx.caller, retreat))
  const rows = await selectAll<RetreatStaffRow>(
    ctx.db,
    'SELECT * FROM retreat_staff WHERE retreat_id = ? ORDER BY email',
    [retreat.id],
  )
  return rows.map(retreatStaffFromRow)
}

/** Idempotent: adding an email already on the staff returns the stored entry. */
async function addStaff(
  ctx: DataContext,
  input: { retreatId: string; email: string },
): Promise<RetreatStaffMember> {
  const { retreat } = await requireRetreat(ctx.db, input.retreatId)
  authorize(organizerWriteAllowed(ctx, retreat))
  await ctx.db
    .prepare(
      `INSERT INTO retreat_staff (retreat_id, email, added_by, added_at) VALUES (?, ?, ?, ?)
       ON CONFLICT DO NOTHING`,
    )
    .bind(retreat.id, input.email, ctx.caller?.uid ?? '', ctx.now)
    .run()
  const row = await selectFirst<RetreatStaffRow>(
    ctx.db,
    'SELECT * FROM retreat_staff WHERE retreat_id = ? AND email = ?',
    [retreat.id, input.email],
  )
  return retreatStaffFromRow(row!)
}

async function removeStaff(
  ctx: DataContext,
  input: { retreatId: string; email: string },
): Promise<{ ok: true }> {
  const { retreat } = await requireRetreat(ctx.db, input.retreatId)
  authorize(organizerWriteAllowed(ctx, retreat))
  await ctx.db
    .prepare('DELETE FROM retreat_staff WHERE retreat_id = ? AND email = ?')
    .bind(retreat.id, input.email)
    .run()
  return { ok: true }
}

// --- routes ---

function parseExtraFields(fields: Body): RetreatExtraField[] {
  const value = fields.extraFields
  if (!Array.isArray(value) || value.length > MAX_EXTRA_FIELDS || !value.every(isPlainObject)) {
    throw new DomainError('INVALID_INPUT', `extraFields must be a list of at most ${MAX_EXTRA_FIELDS} objects`)
  }
  return value.map((field) => {
    if (typeof field.key !== 'string' || typeof field.label !== 'string' || typeof field.required !== 'boolean') {
      throw new DomainError('INVALID_INPUT', 'extraFields items need key, label and required')
    }
    const kind = optionalEnumField(field, 'kind', EXTRA_FIELD_KINDS) ?? 'short_text'
    const options = field.options === undefined ? undefined : stringArrayField(field, 'options', MAX_EXTRA_FIELDS)
    return { key: field.key, label: field.label, kind, required: field.required, ...(options && { options }) }
  })
}

function parseSessions(body: Body): SessionInput[] {
  const value = body.sessions
  if (!Array.isArray(value) || value.length > MAX_SESSIONS || !value.every(isPlainObject)) {
    throw new DomainError('INVALID_INPUT', `sessions must be a list of at most ${MAX_SESSIONS} objects`)
  }
  return value.map((session) => {
    if (session.noiDung != null && typeof session.noiDung !== 'string') {
      throw new DomainError('INVALID_INPUT', 'sessions items need a string noiDung')
    }
    const id = optionalStringField(session, 'id')
    return {
      ...(id !== undefined && { id }),
      date: stringField(session, 'date'),
      buoi: enumField(session, 'buoi', SESSION_BUOI),
      startTime: stringField(session, 'startTime'),
      endTime: stringField(session, 'endTime'),
      noiDung: session.noiDung ?? '',
    }
  })
}

function nullableIntField(body: Body, key: string, max: number): number | null {
  return optionalIntField(body, key, { min: 0, max }) ?? null
}

/** `doiTuong`, or the legacy free-text `doiTuongThamDu` as its `ghiChu`. */
function parseDoiTuong(fields: Body): RetreatDoiTuong {
  const doiTuong = optionalObjectField(fields, 'doiTuong')
  if (!doiTuong) {
    const legacy = fields.doiTuongThamDu
    return { ...DEFAULT_RETREAT_DOI_TUONG, ghiChu: typeof legacy === 'string' ? legacy : '' }
  }
  if (typeof doiTuong.ghiChu !== 'string') {
    throw new DomainError('INVALID_INPUT', 'fields.doiTuong.ghiChu must be a string')
  }
  return {
    gioiBo: enumField(doiTuong, 'gioiBo', GIOI_BO_VALUES),
    minGiaoPham: optionalEnumField(doiTuong, 'minGiaoPham', MIN_GIAO_PHAM_VALUES) ?? null,
    minHaLap: nullableIntField(doiTuong, 'minHaLap', 200),
    ghiChu: doiTuong.ghiChu,
  }
}

function parseCertificate(fields: Body): RetreatCertificate {
  const certificate = optionalObjectField(fields, 'certificate')
  if (!certificate) return { ...DEFAULT_RETREAT_CERTIFICATE }
  if (certificate.signerName !== undefined && typeof certificate.signerName !== 'string') {
    throw new DomainError('INVALID_INPUT', 'fields.certificate.signerName must be a string')
  }
  return {
    enabled: optionalBooleanField(certificate, 'enabled') ?? DEFAULT_RETREAT_CERTIFICATE.enabled,
    minRatePct: optionalIntField(certificate, 'minRatePct', { min: 0, max: 100 }) ?? DEFAULT_RETREAT_CERTIFICATE.minRatePct,
    signerName: certificate.signerName ?? '',
    signatureImagePath: optionalStringField(certificate, 'signatureImagePath') ?? null,
    sealImagePath: optionalStringField(certificate, 'sealImagePath') ?? null,
  }
}

function parseParticipatingOrgUnitIds(fields: Body): Retreat['participatingOrgUnitIds'] {
  if (fields.participatingOrgUnitIds == null || fields.participatingOrgUnitIds === 'all') return 'all'
  return stringArrayField(fields, 'participatingOrgUnitIds', MAX_PARTICIPATING_ORG_UNITS)
}

const REQUIRED_TEXT_FIELDS = [
  'name',
  'diaDiem',
  'thoiGianBatDau',
  'thoiGianKetThuc',
  'dangKyMoTu',
  'dangKyDongLuc',
] as const

/** Only the writable fields, so nothing else reaches the `data` JSON. */
function parseFields(body: Body): RetreatWritableFields {
  const fields = objectField(body, 'fields')
  const text = Object.fromEntries(
    REQUIRED_TEXT_FIELDS.map((key) => {
      if (typeof fields[key] !== 'string') {
        throw new DomainError('INVALID_INPUT', `fields.${key} must be a string`)
      }
      return [key, fields[key]]
    }),
  ) as Record<(typeof REQUIRED_TEXT_FIELDS)[number], string>
  if (fields.noiDung !== undefined && typeof fields.noiDung !== 'string') {
    throw new DomainError('INVALID_INPUT', 'fields.noiDung must be a string')
  }
  return {
    ...text,
    ...(fields.noiDung !== undefined && { noiDung: fields.noiDung }),
    loai: optionalEnumField(fields, 'loai', RETREAT_LOAI_VALUES) ?? 'khac',
    doiTuong: parseDoiTuong(fields),
    extraFields: parseExtraFields(fields),
    quyenDangKy: enumField(fields, 'quyenDangKy', QUYEN_DANG_KY),
    participatingOrgUnitIds: parseParticipatingOrgUnitIds(fields),
    certificate: parseCertificate(fields),
  }
}

export const retreatRoutes: Record<string, DataRoute> = {
  'retreats/get': route((body) => ({ id: stringField(body, 'id') }), getById),
  'retreats/list': route(
    (body) => ({
      type: optionalEnumField(body, 'type', RETREAT_TYPES),
      orgUnitId: optionalStringField(body, 'orgUnitId'),
      loai: optionalEnumField(body, 'loai', RETREAT_LOAI_VALUES),
      status: optionalEnumField(body, 'status', RETREAT_STATUSES),
      limit: optionalIntField(body, 'limit', { min: 1, max: MAX_PAGE_SIZE }) ?? DEFAULT_PAGE_SIZE,
      cursor: optionalStringField(body, 'cursor'),
    }),
    list,
  ),
  'retreats/create': route(
    (body) => ({
      type: optionalEnumField(body, 'type', RETREAT_TYPES) ?? 'giao_doan',
      orgUnitId: nullableStringField(body, 'orgUnitId'),
      fields: parseFields(body),
    }),
    create,
  ),
  'retreats/update': route(
    (body) => ({ id: stringField(body, 'id'), fields: parseFields(body) }),
    update,
  ),
  'retreats/set-status': route(
    (body) => ({ id: stringField(body, 'id'), status: enumField(body, 'status', SET_STATUS_VALUES) }),
    setStatus,
  ),
  'retreats/delete': route((body) => ({ id: stringField(body, 'id') }), deleteRetreat),
  'retreats/delete-many': route(
    (body) => ({ ids: stringArrayField(body, 'ids', MAX_IDS) }),
    deleteMany,
  ),
  'retreat-sessions/list': route((body) => ({ retreatId: stringField(body, 'retreatId') }), listSessions),
  'retreat-sessions/save': route(
    (body) => ({ retreatId: stringField(body, 'retreatId'), sessions: parseSessions(body) }),
    saveSessions,
  ),
  'retreat-staff/list': route((body) => ({ retreatId: stringField(body, 'retreatId') }), listStaff),
  'retreat-staff/add': route(
    (body) => ({ retreatId: stringField(body, 'retreatId'), email: parseStaffEmail(body) }),
    addStaff,
  ),
  'retreat-staff/remove': route(
    (body) => ({ retreatId: stringField(body, 'retreatId'), email: parseStaffEmail(body) }),
    removeStaff,
  ),
}
