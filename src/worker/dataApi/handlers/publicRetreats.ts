import { canMemberAccessRegistration } from '#/domain/authz/memberSession'
import { DomainError } from '#/domain/errors'
import { memberIdentityMatches } from '#/domain/memberIdentityMatches'
import { memberRegistrationDisplayStatus } from '#/domain/memberRegistrationDisplay'
import {
  VERIFICATION_GENERIC_ERROR,
  VERIFICATION_MULTIPLE_PHONE_ERROR,
  assertVerificationNotBlocked,
  nextFailedVerificationAttempt,
  type VerificationAttemptState,
} from '#/domain/memberVerification'
import { normalizeVnPhone } from '#/domain/normalize'
import type { OrgListStatus } from '#/domain/retreatOrgList'
import {
  assertCanRegister,
  validateExtraAnswers,
} from '#/domain/retreatRegistrationRules'
import {
  assertRegistrationPending,
  retreatRegistrationId,
  type RetreatRegistration,
} from '#/domain/retreatRegistration'
import type { Retreat } from '#/domain/retreat'
import type { DataContext } from '../context'
import { isPlainObject, stringField, type Body } from '../input'
import { authorize } from '../records'
import { route, type DataRoute } from '../route'
import { memberFromRow, type MemberRow } from '../rows/member'
import {
  registrationFromRow,
  registrationToRow,
  type RegistrationRow,
} from '../rows/registration'
import { retreatFromRow, type RetreatRow } from '../rows/retreat'
import {
  chunk,
  conflictGuard,
  insertNewStatement,
  MAX_BOUND_PARAMS,
  placeholders,
  insertStatement,
  newRecordId,
  runBatch,
  selectAll,
  selectFirst,
  updateVersionedStatement,
} from '../sql'
import {
  endMemberSession,
  prepareMemberSession,
  requireMemberSession,
} from '../memberSession'

// Public member portal (phase 3): open retreats, SĐT+CCCD+DOB verification,
// my-retreats list / register / cancel. Auth is the member_sessions token.

const MAX_EXTRA_ANSWERS = 50
const LIST_OPEN_LIMIT = 100

export type PublicOpenRetreatItem = {
  id: string
  name: string
  type: Retreat['type']
  orgUnitId: string | null
  loai: Retreat['loai']
  diaDiem: string
  thoiGianBatDau: string
  thoiGianKetThuc: string
  dangKyDongLuc: string
  startDate: string | null
}

export type MyRetreatListItem = {
  registration: RetreatRegistration
  retreat: {
    id: string
    name: string
    type: Retreat['type']
    orgUnitId: string | null
    diaDiem: string
    thoiGianBatDau: string
    thoiGianKetThuc: string
    status: Retreat['status']
  }
  displayStatus: ReturnType<typeof memberRegistrationDisplayStatus>
  /** Set once the retreat finished and the member earned a certificate (AC42). */
  certificateNumber: string | null
}

type AttemptRow = {
  key: string
  failures: number
  window_started_at: string
  blocked_until: string | null
}

function attemptFromRow(row: AttemptRow): VerificationAttemptState {
  return {
    key: row.key,
    failures: row.failures,
    windowStartedAt: row.window_started_at,
    blockedUntil: row.blocked_until,
  }
}

async function readAttempt(
  db: D1Database,
  key: string,
): Promise<VerificationAttemptState | null> {
  const row = await selectFirst<AttemptRow>(
    db,
    'SELECT key, failures, window_started_at, blocked_until FROM verification_attempts WHERE key = ?',
    [key],
  )
  return row ? attemptFromRow(row) : null
}

function attemptUpsertStatement(
  db: D1Database,
  attempt: VerificationAttemptState,
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO verification_attempts (key, failures, window_started_at, blocked_until)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         failures = excluded.failures,
         window_started_at = excluded.window_started_at,
         blocked_until = excluded.blocked_until`,
    )
    .bind(attempt.key, attempt.failures, attempt.windowStartedAt, attempt.blockedUntil)
}

async function recordVerificationFailure(
  ctx: DataContext,
  key: string,
): Promise<never> {
  const current = await readAttempt(ctx.db, key)
  const next = nextFailedVerificationAttempt(current, key, ctx.now)
  await runBatch(ctx.db, [attemptUpsertStatement(ctx.db, next)])
  throw new DomainError('INVALID_INPUT', VERIFICATION_GENERIC_ERROR)
}

function clearAttemptStatement(db: D1Database, key: string): D1PreparedStatement {
  return db.prepare('DELETE FROM verification_attempts WHERE key = ?').bind(key)
}

function parseExtraAnswers(body: Body): Record<string, string | number | boolean> {
  const raw = body.extraAnswers
  if (raw === undefined) return {}
  if (!isPlainObject(raw)) {
    throw new DomainError('INVALID_INPUT', 'extraAnswers must be an object')
  }
  const entries = Object.entries(raw)
  if (entries.length > MAX_EXTRA_ANSWERS) {
    throw new DomainError('INVALID_INPUT', 'extraAnswers has too many fields')
  }
  const answers: Record<string, string | number | boolean> = {}
  for (const [key, value] of entries) {
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
      throw new DomainError('INVALID_INPUT', 'extraAnswers values must be string, number or boolean')
    }
    answers[key] = value
  }
  return answers
}

function toOpenItem(retreat: Retreat, startDate: string | null): PublicOpenRetreatItem {
  return {
    id: retreat.id,
    name: retreat.name,
    type: retreat.type,
    orgUnitId: retreat.orgUnitId,
    loai: retreat.loai,
    diaDiem: retreat.diaDiem,
    thoiGianBatDau: retreat.thoiGianBatDau,
    thoiGianKetThuc: retreat.thoiGianKetThuc,
    dangKyDongLuc: retreat.dangKyDongLuc,
    startDate,
  }
}

/** AC7: open + inside window + self registration allowed (filter in SQL). */
async function listOpen(
  ctx: DataContext,
): Promise<{ items: PublicOpenRetreatItem[] }> {
  const rows = await selectAll<RetreatRow>(
    ctx.db,
    `SELECT * FROM retreats
     WHERE status = 'open'
       AND json_extract(data, '$.dangKyMoTu') <= ?
       AND json_extract(data, '$.dangKyDongLuc') >= ?
       AND json_extract(data, '$.quyenDangKy') IN ('tu_dang_ky', 'both')
     ORDER BY start_date DESC, id
     LIMIT ?`,
    [ctx.now, ctx.now, LIST_OPEN_LIMIT],
  )
  return {
    items: rows.map((row) => toOpenItem(retreatFromRow(row), row.start_date)),
  }
}

async function getPublicRetreat(
  ctx: DataContext,
  input: { id: string },
): Promise<Retreat | null> {
  const row = await selectFirst<RetreatRow>(ctx.db, 'SELECT * FROM retreats WHERE id = ?', [
    input.id,
  ])
  return row ? retreatFromRow(row) : null
}

type StartOutcome = { outcome: 'found' } | { outcome: 'not_found' }

async function startSession(
  ctx: DataContext,
  input: { phone: string },
): Promise<StartOutcome> {
  const phone = normalizeVnPhone(input.phone)
  const attempt = await readAttempt(ctx.db, phone)
  assertVerificationNotBlocked(attempt, ctx.now)

  const matches = await selectAll<MemberRow>(
    ctx.db,
    'SELECT * FROM members WHERE phone = ? ORDER BY id LIMIT 5',
    [phone],
  )

  if (matches.length === 0) return { outcome: 'not_found' }
  if (matches.length > 1) {
    throw new DomainError('INVALID_INPUT', VERIFICATION_MULTIPLE_PHONE_ERROR)
  }
  return { outcome: 'found' }
}

type VerifyResult = {
  sessionToken: string
  expiresAt: string
  memberId: string
}

async function verifySession(
  ctx: DataContext,
  input: { phone: string; cccd: string; ngaySinh: string },
): Promise<VerifyResult> {
  const phone = normalizeVnPhone(input.phone)
  const attempt = await readAttempt(ctx.db, phone)
  assertVerificationNotBlocked(attempt, ctx.now)

  const matches = await selectAll<MemberRow>(
    ctx.db,
    'SELECT * FROM members WHERE phone = ? ORDER BY id LIMIT 5',
    [phone],
  )

  if (matches.length !== 1) {
    return recordVerificationFailure(ctx, phone)
  }

  const member = memberFromRow(matches[0]!)
  if (!memberIdentityMatches(member, { cccd: input.cccd, ngaySinh: input.ngaySinh })) {
    return recordVerificationFailure(ctx, phone)
  }

  const session = await prepareMemberSession(ctx, member.id)
  await runBatch(ctx.db, [clearAttemptStatement(ctx.db, phone), session.statement])
  return {
    sessionToken: session.sessionToken,
    expiresAt: session.expiresAt,
    memberId: member.id,
  }
}

async function listMyRetreats(
  ctx: DataContext,
  body: Body,
): Promise<{ items: MyRetreatListItem[] }> {
  const session = await requireMemberSession(ctx, body)
  const rows = await selectAll<RegistrationRow & { version?: number }>(
    ctx.db,
    `SELECT * FROM retreat_registrations
     WHERE member_id = ?
     ORDER BY created_at DESC, id DESC`,
    [session.memberId],
  )

  const retreatIds = [...new Set(rows.map((row) => row.retreat_id))]
  const retreatRows =
    retreatIds.length === 0
      ? []
      : await selectAll<RetreatRow>(
          ctx.db,
          `SELECT * FROM retreats WHERE id IN (${retreatIds.map(() => '?').join(', ')})`,
          retreatIds,
        )
  const retreatById = new Map(retreatRows.map((row) => [row.id, retreatFromRow(row)]))

  const certificateNumbers = await certificateNumbersByRegistration(
    ctx.db,
    rows.filter((row) => row.participation === 'completed').map((row) => row.id),
  )

  const items: MyRetreatListItem[] = []
  for (const row of rows) {
    const registration = registrationFromRow(row)
    authorize(canMemberAccessRegistration(session, registration))
    const retreat = retreatById.get(registration.retreatId)
    if (!retreat) continue
    items.push({
      registration,
      retreat: {
        id: retreat.id,
        name: retreat.name,
        type: retreat.type,
        orgUnitId: retreat.orgUnitId,
        diaDiem: retreat.diaDiem,
        thoiGianBatDau: retreat.thoiGianBatDau,
        thoiGianKetThuc: retreat.thoiGianKetThuc,
        status: retreat.status,
      },
      displayStatus: memberRegistrationDisplayStatus(registration),
      certificateNumber: certificateNumbers.get(registration.id) ?? null,
    })
  }
  return { items }
}

/** Certificate numbers by registration id, in one query per chunk (unique `registration_id` index). */
async function certificateNumbersByRegistration(
  db: D1Database,
  registrationIds: readonly string[],
): Promise<Map<string, string>> {
  const numbers = new Map<string, string>()
  for (const ids of chunk(registrationIds, MAX_BOUND_PARAMS)) {
    const rows = await selectAll<{ registration_id: string; number: string }>(
      db,
      `SELECT registration_id, number FROM retreat_certificates
       WHERE registration_id IN (${placeholders(ids.length)})`,
      ids,
    )
    for (const row of rows) numbers.set(row.registration_id, row.number)
  }
  return numbers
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

async function readRegistrationVersioned(
  db: D1Database,
  id: string,
): Promise<{ registration: RetreatRegistration; version: number } | null> {
  const row = await selectFirst<RegistrationRow & { version: number }>(
    db,
    'SELECT * FROM retreat_registrations WHERE id = ?',
    [id],
  )
  return row ? { registration: registrationFromRow(row), version: row.version } : null
}

async function registerMyRetreat(
  ctx: DataContext,
  body: Body,
): Promise<RetreatRegistration> {
  const session = await requireMemberSession(ctx, body)
  const retreatId = stringField(body, 'retreatId')
  const extraAnswers = parseExtraAnswers(body)

  const retreatRow = await selectFirst<RetreatRow>(
    ctx.db,
    'SELECT * FROM retreats WHERE id = ?',
    [retreatId],
  )
  if (!retreatRow) throw new DomainError('NOT_FOUND', 'Retreat not found')
  const retreat = retreatFromRow(retreatRow)

  const memberRow = await selectFirst<MemberRow>(
    ctx.db,
    'SELECT * FROM members WHERE id = ?',
    [session.memberId],
  )
  if (!memberRow) throw new DomainError('NOT_FOUND', 'Member not found')
  const member = memberFromRow(memberRow)

  const existing = await readRegistrationVersioned(
    ctx.db,
    retreatRegistrationId(retreatId, session.memberId),
  )
  const orgListStatus = await readOrgListStatus(ctx.db, retreatId, member.orgUnitId)

  assertCanRegister({
    retreat,
    member,
    orgListStatus,
    existing: existing?.registration ?? null,
    via: 'self',
    nowIso: ctx.now,
  })
  validateExtraAnswers(retreat.extraFields, extraAnswers)

  const registration: RetreatRegistration = {
    id: retreatRegistrationId(retreatId, session.memberId),
    retreatId,
    memberId: session.memberId,
    orgUnitId: member.orgUnitId,
    registeredVia: 'self',
    registeredBy: null,
    extraAnswers,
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
    createdAt: existing?.registration.createdAt ?? ctx.now,
    updatedAt: ctx.now,
  }

  if (existing) {
    await runBatch(ctx.db, [
      updateVersionedStatement(
        ctx.db,
        'retreat_registrations',
        registrationToRow(registration),
        existing.version,
      ),
      conflictGuard(ctx.db),
    ])
  } else {
    await runBatch(ctx.db, [
      insertNewStatement(ctx.db, 'retreat_registrations', registrationToRow(registration)),
      conflictGuard(ctx.db),
    ])
  }
  return registration
}

async function cancelMyRetreat(
  ctx: DataContext,
  body: Body,
): Promise<RetreatRegistration> {
  const session = await requireMemberSession(ctx, body)
  const registrationId = stringField(body, 'registrationId')
  const existing = await readRegistrationVersioned(ctx.db, registrationId)
  if (!existing) throw new DomainError('NOT_FOUND', 'Registration not found')

  authorize(canMemberAccessRegistration(session, existing.registration))
  assertRegistrationPending(existing.registration.status)

  const registration: RetreatRegistration = {
    ...existing.registration,
    status: 'cancelled',
    cancelledBy: session.memberId,
    cancelledAt: ctx.now,
    updatedAt: ctx.now,
  }

  const actionId = newRecordId()
  await runBatch(ctx.db, [
    updateVersionedStatement(
      ctx.db,
      'retreat_registrations',
      registrationToRow(registration),
      existing.version,
    ),
    conflictGuard(ctx.db),
    insertStatement(ctx.db, 'retreat_actions', {
      id: actionId,
      retreat_id: registration.retreatId,
      org_unit_id: registration.orgUnitId,
      action: 'cancel_registration',
      actor: session.memberId,
      at: ctx.now,
      note: null,
      data: JSON.stringify({ registrationId: registration.id }),
    }),
  ])
  return registration
}

export const publicRetreatsRoutes: Record<string, DataRoute> = {
  'public-retreats/list-open': route(() => ({}), listOpen),
  'public-retreats/get': route((body) => ({ id: stringField(body, 'id') }), getPublicRetreat),
  'member-session/start': route(
    (body) => ({ phone: stringField(body, 'phone') }),
    startSession,
  ),
  'member-session/verify': route(
    (body) => ({
      phone: stringField(body, 'phone'),
      cccd: stringField(body, 'cccd'),
      ngaySinh: stringField(body, 'ngaySinh'),
    }),
    verifySession,
  ),
  'member-session/end': route((body) => body, async (ctx, body) => {
    await endMemberSession(ctx, body)
    return { ok: true }
  }),
  'my-retreats/list': route((body) => body, listMyRetreats),
  'my-retreats/register': route((body) => body, registerMyRetreat),
  'my-retreats/cancel': route((body) => body, cancelMyRetreat),
}
