import { canWriteDirectory, isHePhaiScope, type Caller } from '#/domain/authz/caller'
import { canActOnOrgPart } from '#/domain/authz/registrations'
import { canEditAttendance, canRecordAttendance } from '#/domain/authz/retreatAttendance'
import { canViewRetreat } from '#/domain/authz/retreats'
import { DomainError } from '#/domain/errors'
import { isoToGmt7Date } from '#/domain/gmt7Date'
import type { Retreat } from '#/domain/retreat'
import type {
  AttendanceAbsentMember,
  AttendanceAssignment,
  AttendanceMemberStat,
  AttendanceMethod,
  AttendanceScanMember,
  AttendanceScanResult,
  AttendanceScanStatus,
  AttendanceSearchHit,
  AttendanceSessionSummary,
  AttendanceStats,
  RetreatAttendance,
} from '#/domain/retreatAttendance'
import { RETREAT_ATTENDEE_ORDER_SQL } from '#/domain/retreatAttendeeSort'
import type { RetreatSession } from '#/domain/retreatSession'
import { isSessionElapsed, pickCurrentSession, sessionsOnDate } from '#/domain/retreatSessionPick'
import type { SanghaType } from '#/domain/types'
import type { DataContext } from '../context'
import { optionalBooleanField, optionalStringField, stringField, type Body } from '../input'
import { authorize } from '../records'
import { route, type DataRoute } from '../route'
import { retreatFromRow, type RetreatRow } from '../rows/retreat'
import { retreatSessionFromRow, type RetreatSessionRow } from '../rows/retreatSession'
import type { ColumnValue } from '../rows/rowValues'
import {
  conflictGuard,
  insertNewStatement,
  newRecordId,
  placeholders,
  runBatch,
  selectAll,
  selectFirst,
} from '../sql'

// Phase 8: attendance taking and stats (R36–R40, R42, AC30–AC34).

/** R42: attendees that count in totals and rates (withdrawn never do). */
const COUNTED_PARTICIPATION_SQL = `('official', 'completed', 'not_passed')`
const BELOW_THRESHOLD_RATE = 0.8
const SEARCH_LIMIT = 20
const MAX_ASSIGNMENTS = 20
const MAX_QUERY_LENGTH = 100

type AttendanceRow = {
  id: string
  retreat_id: string
  session_id: string
  registration_id: string
  present: number
  method: AttendanceMethod
  recorded_by: string
  recorded_at: string
  version: number
}

type AttendeeRow = {
  id: string
  retreat_id: string
  org_unit_id: string
  participation: string | null
  sangha_type: SanghaType
  m_rank: string | null
  phap_danh: string | null
  the_danh: string | null
  o_name: string
}

const ATTENDEE_SELECT = `
  r.id, r.retreat_id, r.org_unit_id, r.participation,
  m.sangha_type, m.giao_pham_he_phai_rank AS m_rank,
  json_extract(m.data, '$.phapDanh') AS phap_danh,
  json_extract(m.data, '$.theDanh') AS the_danh,
  o.name AS o_name
`

async function readRetreat(db: D1Database, id: string): Promise<Retreat> {
  const row = await selectFirst<RetreatRow>(db, 'SELECT * FROM retreats WHERE id = ?', [id])
  if (!row) throw new DomainError('NOT_FOUND', 'Retreat not found')
  return retreatFromRow(row)
}

async function readSession(db: D1Database, retreatId: string, sessionId: string): Promise<RetreatSession> {
  const row = await selectFirst<RetreatSessionRow>(
    db,
    'SELECT * FROM retreat_sessions WHERE id = ? AND retreat_id = ?',
    [sessionId, retreatId],
  )
  if (!row) throw new DomainError('NOT_FOUND', 'Session not found')
  return retreatSessionFromRow(row)
}

async function readSessions(db: D1Database, retreatIds: string[]): Promise<RetreatSession[]> {
  const rows = await selectAll<RetreatSessionRow>(
    db,
    `SELECT * FROM retreat_sessions WHERE retreat_id IN (${placeholders(retreatIds.length)}) ORDER BY date, start_time`,
    retreatIds,
  )
  return rows.map(retreatSessionFromRow)
}

/** R36, AC30: only the staff the organizer assigned to this retreat record attendance. */
async function requireRecorder(ctx: DataContext, retreat: Retreat): Promise<void> {
  const staff = await selectAll<{ email: string }>(
    ctx.db,
    'SELECT email FROM retreat_staff WHERE retreat_id = ?',
    [retreat.id],
  )
  authorize(
    canRecordAttendance(
      ctx.caller,
      retreat,
      staff.map((row) => row.email),
    ),
  )
}

function assertFinalized(retreat: Retreat): void {
  if (retreat.status !== 'finalized') {
    throw new DomainError('INVALID_STATUS', 'Attendance is only taken while the retreat is finalized')
  }
}

/** R37: scanning and marking only work on today's (GMT+7) sessions of a finalized retreat. */
async function readScannableSession(
  ctx: DataContext,
  retreat: Retreat,
  sessionId: string,
): Promise<RetreatSession> {
  assertFinalized(retreat)
  const session = await readSession(ctx.db, retreat.id, sessionId)
  if (session.date !== isoToGmt7Date(ctx.now)) {
    throw new DomainError('INVALID_STATUS', 'Session is not today')
  }
  return session
}

type Counts = { totals: Map<string, number>; presents: Map<string, number> }

/** Official (non-withdrawn) totals per retreat and present counts per session, in two queries. */
async function loadCounts(db: D1Database, retreatIds: string[], sessionId?: string): Promise<Counts> {
  const retreatIn = placeholders(retreatIds.length)
  const [totalRows, presentRows] = await Promise.all([
    selectAll<{ retreat_id: string; n: number }>(
      db,
      `SELECT retreat_id, COUNT(*) AS n FROM retreat_registrations
       WHERE retreat_id IN (${retreatIn}) AND participation IN ${COUNTED_PARTICIPATION_SQL}
       GROUP BY retreat_id`,
      retreatIds,
    ),
    selectAll<{ session_id: string; n: number }>(
      db,
      `SELECT a.session_id, COUNT(*) AS n
       FROM retreat_attendance a
       JOIN retreat_registrations r ON r.id = a.registration_id
       WHERE a.retreat_id IN (${retreatIn}) ${sessionId ? 'AND a.session_id = ?' : ''}
         AND a.present = 1 AND r.participation IN ${COUNTED_PARTICIPATION_SQL}
       GROUP BY a.session_id`,
      sessionId ? [...retreatIds, sessionId] : retreatIds,
    ),
  ])
  return {
    totals: new Map(totalRows.map((row) => [row.retreat_id, row.n])),
    presents: new Map(presentRows.map((row) => [row.session_id, row.n])),
  }
}

function rate(present: number, total: number): number | null {
  return total === 0 ? null : present / total
}

function toSessionSummary(
  session: RetreatSession,
  presentCount: number,
  totalCount: number,
  now: string,
): AttendanceSessionSummary {
  return {
    id: session.id,
    date: session.date,
    buoi: session.buoi,
    startTime: session.startTime,
    endTime: session.endTime,
    noiDung: session.noiDung,
    presentCount,
    totalCount,
    rate: rate(presentCount, totalCount),
    elapsed: isSessionElapsed(session, now),
  }
}

function toScanMember(row: AttendeeRow): AttendanceScanMember {
  return {
    registrationId: row.id,
    phapDanh: row.phap_danh,
    theDanh: row.the_danh,
    sanghaType: row.sangha_type,
    giaoPhamHePhaiRank: row.m_rank,
    orgUnitName: row.o_name,
  }
}

async function myAssignments(ctx: DataContext): Promise<{ items: AttendanceAssignment[] }> {
  const email = ctx.caller?.email?.toLowerCase()
  if (!email) throw new DomainError('FORBIDDEN', 'Not allowed')

  // `+r.status` keeps the planner on the staff email index instead of every finalized retreat.
  const rows = await selectAll<RetreatRow>(
    ctx.db,
    `SELECT r.* FROM retreat_staff s
     JOIN retreats r ON r.id = s.retreat_id
     WHERE s.email = ? AND +r.status = 'finalized'
     ORDER BY r.start_date DESC, r.id
     LIMIT ${MAX_ASSIGNMENTS}`,
    [email],
  )
  if (rows.length === 0) return { items: [] }

  const retreatIds = rows.map((row) => row.id)
  const [sessions, counts] = await Promise.all([
    readSessions(ctx.db, retreatIds),
    loadCounts(ctx.db, retreatIds),
  ])
  const today = isoToGmt7Date(ctx.now)

  const items = rows.map((row): AttendanceAssignment => {
    const retreat = retreatFromRow(row)
    const own = sessions.filter((session) => session.retreatId === retreat.id)
    const byId = new Map(own.map((session) => [session.id, session]))
    const total = counts.totals.get(retreat.id) ?? 0
    return {
      retreatId: retreat.id,
      name: retreat.name,
      status: retreat.status,
      thoiGianBatDau: retreat.thoiGianBatDau,
      thoiGianKetThuc: retreat.thoiGianKetThuc,
      diaDiem: retreat.diaDiem,
      todaySessions: sessionsOnDate(own, today).map((picked) => {
        const session = byId.get(picked.id) as RetreatSession
        return toSessionSummary(session, counts.presents.get(session.id) ?? 0, total, ctx.now)
      }),
      currentSessionId: pickCurrentSession(own, ctx.now)?.id ?? null,
    }
  })
  return { items }
}

function retreatStatusFinalizedGuard(db: D1Database, retreatId: string): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO write_conflicts SELECT 1 WHERE NOT EXISTS (
         SELECT 1 FROM retreats WHERE id = ? AND status = 'finalized')`,
    )
    .bind(retreatId)
}

async function readAttendance(
  db: D1Database,
  sessionId: string,
  registrationId: string,
): Promise<AttendanceRow | null> {
  return selectFirst<AttendanceRow>(
    db,
    'SELECT * FROM retreat_attendance WHERE session_id = ? AND registration_id = ?',
    [sessionId, registrationId],
  )
}

/**
 * Inserts the (session, registration) row, or updates the existing one at its
 * read version; followed by the guard so a lost race aborts the batch.
 */
function upsertAttendance(
  ctx: DataContext,
  existing: AttendanceRow | null,
  input: { retreatId: string; sessionId: string; registrationId: string; present: boolean; method: AttendanceMethod },
): { statements: D1PreparedStatement[]; result: RetreatAttendance } {
  const result: RetreatAttendance = {
    id: existing?.id ?? newRecordId(),
    retreatId: input.retreatId,
    sessionId: input.sessionId,
    registrationId: input.registrationId,
    present: input.present,
    method: input.method,
    recordedBy: ctx.caller?.uid ?? '',
    recordedAt: ctx.now,
  }
  const write = existing
    ? ctx.db
        .prepare(
          `UPDATE retreat_attendance
           SET present = ?, method = ?, recorded_by = ?, recorded_at = ?, version = version + 1
           WHERE id = ? AND version = ?`,
        )
        .bind(input.present ? 1 : 0, input.method, result.recordedBy, ctx.now, existing.id, existing.version)
    : insertNewStatement(ctx.db, 'retreat_attendance', {
        id: result.id,
        retreat_id: input.retreatId,
        session_id: input.sessionId,
        registration_id: input.registrationId,
        present: input.present ? 1 : 0,
        method: input.method,
        recorded_by: result.recordedBy,
        recorded_at: ctx.now,
        version: 1,
      })
  return { statements: [write, conflictGuard(ctx.db)], result }
}

type AttendeeLookup = { by: 'qr_token' | 'id'; value: string }

async function readAttendee(db: D1Database, lookup: AttendeeLookup): Promise<AttendeeRow | null> {
  return selectFirst<AttendeeRow>(
    db,
    `SELECT ${ATTENDEE_SELECT}
     FROM retreat_registrations r
     JOIN members m ON m.id = r.member_id
     JOIN org_units o ON o.id = r.org_unit_id
     WHERE r.${lookup.by} = ?`,
    [lookup.value],
  )
}

/** One attempt of scan / mark: resolve the attendee, then record it once per session (R39, AC32). */
async function tryRecord(
  ctx: DataContext,
  input: { retreatId: string; sessionId: string; method: AttendanceMethod; lookup: AttendeeLookup },
): Promise<AttendanceScanResult> {
  const { db } = ctx
  const retreat = await readRetreat(db, input.retreatId)
  await requireRecorder(ctx, retreat)
  await readScannableSession(ctx, retreat, input.sessionId)

  const counted = async (
    status: AttendanceScanStatus,
    member: AttendeeRow | null,
    times: { recordedAt?: string; alreadyAt?: string } = {},
  ): Promise<AttendanceScanResult> => {
    const counts = await loadCounts(db, [retreat.id], input.sessionId)
    return {
      status,
      member: member ? toScanMember(member) : null,
      recordedAt: times.recordedAt ?? null,
      alreadyAt: times.alreadyAt ?? null,
      presentCount: counts.presents.get(input.sessionId) ?? 0,
      totalCount: counts.totals.get(retreat.id) ?? 0,
    }
  }

  const attendee = await readAttendee(db, input.lookup)
  if (!attendee) return counted('invalid', null)
  // Another retreat's attendee is never described to this retreat's staff.
  if (attendee.retreat_id !== retreat.id) return counted('not_in_retreat', null)
  if (attendee.participation === 'withdrawn') return counted('withdrawn', attendee)
  if (attendee.participation !== 'official') return counted('invalid', null)

  const existing = await readAttendance(db, input.sessionId, attendee.id)
  if (existing?.present === 1) return counted('already', attendee, { alreadyAt: existing.recorded_at })

  const { statements } = upsertAttendance(ctx, existing, {
    retreatId: retreat.id,
    sessionId: input.sessionId,
    registrationId: attendee.id,
    present: true,
    method: input.method,
  })
  await runBatch(db, [retreatStatusFinalizedGuard(db, retreat.id), ...statements])
  return counted('recorded', attendee, { recordedAt: ctx.now })
}

/** A double scan racing another device loses the guard once; the retry then reports `already`. */
async function record(
  ctx: DataContext,
  input: { retreatId: string; sessionId: string; method: AttendanceMethod; lookup: AttendeeLookup },
): Promise<AttendanceScanResult> {
  try {
    return await tryRecord(ctx, input)
  } catch (error) {
    if (error instanceof DomainError && error.code === 'CONFLICT') return tryRecord(ctx, input)
    throw error
  }
}

function requiredBooleanField(body: Body, key: string): boolean {
  const value = optionalBooleanField(body, key)
  if (value === undefined) throw new DomainError('INVALID_INPUT', `${key} must be a boolean`)
  return value
}

const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&')

type SearchRow = AttendeeRow & { present: number | null; recorded_at: string | null }

async function search(
  ctx: DataContext,
  input: { retreatId: string; sessionId: string; q: string },
): Promise<{ items: AttendanceSearchHit[] }> {
  const { db } = ctx
  const q = input.q.trim()
  if (q.length === 0 || q.length > MAX_QUERY_LENGTH) {
    throw new DomainError('INVALID_INPUT', `q must be 1 to ${MAX_QUERY_LENGTH} characters`)
  }
  const retreat = await readRetreat(db, input.retreatId)
  await requireRecorder(ctx, retreat)
  assertFinalized(retreat)
  await readSession(db, retreat.id, input.sessionId)

  const like = `%${escapeLike(q)}%`
  const rows = await selectAll<SearchRow>(
    db,
    `SELECT ${ATTENDEE_SELECT}, a.present, a.recorded_at
     FROM retreat_registrations r
     JOIN members m ON m.id = r.member_id
     JOIN org_units o ON o.id = r.org_unit_id
     LEFT JOIN retreat_attendance a ON a.session_id = ? AND a.registration_id = r.id
     WHERE r.retreat_id = ? AND r.participation = 'official'
       AND (json_extract(m.data, '$.phapDanh') LIKE ? ESCAPE '\\'
         OR json_extract(m.data, '$.theDanh') LIKE ? ESCAPE '\\')
     ORDER BY ${RETREAT_ATTENDEE_ORDER_SQL}
     LIMIT ${SEARCH_LIMIT}`,
    [input.sessionId, retreat.id, like, like],
  )
  return {
    items: rows.map((row) => {
      const present = row.present === 1
      return {
        registrationId: row.id,
        phapDanh: row.phap_danh,
        theDanh: row.the_danh,
        sanghaType: row.sangha_type,
        giaoPhamHePhaiRank: row.m_rank,
        orgUnitName: row.o_name,
        present,
        recordedAt: present ? row.recorded_at : null,
      }
    }),
  }
}

/** R40, AC33: an organizer corrects a started session of a finalized retreat; the audit row shares the batch. */
async function setAttendance(
  ctx: DataContext,
  input: { retreatId: string; sessionId: string; registrationId: string; present: boolean },
): Promise<RetreatAttendance> {
  const { db, caller } = ctx
  const retreat = await readRetreat(db, input.retreatId)
  authorize(canEditAttendance(caller, retreat))
  assertFinalized(retreat)
  const session = await readSession(db, retreat.id, input.sessionId)
  if (!isSessionElapsed(session, ctx.now)) {
    throw new DomainError('INVALID_STATUS', 'Session has not started')
  }

  const attendee = await readAttendee(db, { by: 'id', value: input.registrationId })
  if (!attendee || attendee.retreat_id !== retreat.id) {
    throw new DomainError('NOT_FOUND', 'Registration not found')
  }
  authorize(canActOnOrgPart(caller, retreat, attendee.org_unit_id))
  if (attendee.participation !== 'official') {
    throw new DomainError('INVALID_STATUS', 'Registration is not an official attendee')
  }

  const existing = await readAttendance(db, input.sessionId, attendee.id)
  const { statements, result } = upsertAttendance(ctx, existing, {
    retreatId: retreat.id,
    sessionId: input.sessionId,
    registrationId: attendee.id,
    present: input.present,
    method: 'manual',
  })
  await runBatch(db, [
    retreatStatusFinalizedGuard(db, retreat.id),
    ...statements,
    db
      .prepare(
        `INSERT INTO retreat_actions (id, retreat_id, org_unit_id, action, actor, at, note, data)
         VALUES (?, ?, ?, 'attendance_edit', ?, ?, NULL, ?)`,
      )
      .bind(
        newRecordId(),
        retreat.id,
        attendee.org_unit_id,
        caller?.uid ?? '',
        ctx.now,
        JSON.stringify({
          registrationId: attendee.id,
          sessionId: input.sessionId,
          present: input.present,
        }),
      ),
  ])
  return result
}

/**
 * Org unit the stats are limited to: giáo đoàn admins always their own part;
 * hệ phái may pass one or see every part.
 */
function scopeOrgUnit(caller: Caller, retreat: Retreat, requested: string | undefined): string | null {
  authorize(canViewRetreat(caller, retreat) && canWriteDirectory(caller))
  const orgUnitId = requested ?? (isHePhaiScope(caller) ? null : (caller?.claims?.orgUnitId ?? null))
  if (orgUnitId === null) {
    authorize(isHePhaiScope(caller))
    return null
  }
  authorize(canActOnOrgPart(caller, retreat, orgUnitId))
  return orgUnitId
}

async function stats(
  ctx: DataContext,
  input: { retreatId: string; orgUnitId?: string },
): Promise<AttendanceStats> {
  const { db, now } = ctx
  const retreat = await readRetreat(db, input.retreatId)
  const orgUnitId = scopeOrgUnit(ctx.caller, retreat, input.orgUnitId)
  const orgFilter = orgUnitId === null ? '' : 'AND r.org_unit_id = ?'
  const orgParams: ColumnValue[] = orgUnitId === null ? [] : [orgUnitId]

  const [sessions, attendees, records] = await Promise.all([
    readSessions(db, [retreat.id]),
    selectAll<AttendeeRow>(
      db,
      `SELECT ${ATTENDEE_SELECT}
       FROM retreat_registrations r
       JOIN members m ON m.id = r.member_id
       JOIN org_units o ON o.id = r.org_unit_id
       WHERE r.retreat_id = ? AND r.participation IN ${COUNTED_PARTICIPATION_SQL} ${orgFilter}
       ORDER BY ${RETREAT_ATTENDEE_ORDER_SQL}`,
      [retreat.id, ...orgParams],
    ),
    selectAll<{ registration_id: string; session_id: string }>(
      db,
      `SELECT a.registration_id, a.session_id
       FROM retreat_attendance a
       JOIN retreat_registrations r ON r.id = a.registration_id
       WHERE a.retreat_id = ? AND a.present = 1
         AND r.participation IN ${COUNTED_PARTICIPATION_SQL} ${orgFilter}`,
      [retreat.id, ...orgParams],
    ),
  ])

  const presentKeys = new Set(records.map((record) => `${record.session_id}|${record.registration_id}`))
  const isPresent = (sessionId: string, registrationId: string) =>
    presentKeys.has(`${sessionId}|${registrationId}`)
  const elapsedSessions = sessions.filter((session) => isSessionElapsed(session, now))

  const members: AttendanceMemberStat[] = attendees.map((attendee) => {
    const bySession: Record<string, boolean> = {}
    for (const session of elapsedSessions) bySession[session.id] = isPresent(session.id, attendee.id)
    const presentCount = elapsedSessions.filter((session) => bySession[session.id]).length
    return {
      registrationId: attendee.id,
      phapDanh: attendee.phap_danh,
      theDanh: attendee.the_danh,
      sanghaType: attendee.sangha_type,
      giaoPhamHePhaiRank: attendee.m_rank,
      orgUnitId: attendee.org_unit_id,
      orgUnitName: attendee.o_name,
      presentCount,
      elapsedCount: elapsedSessions.length,
      rate: rate(presentCount, elapsedSessions.length),
      bySession,
    }
  })

  const rates = members.flatMap((member) => (member.rate === null ? [] : [member.rate]))
  const presentBySession = new Map<string, number>()
  for (const record of records) {
    presentBySession.set(record.session_id, (presentBySession.get(record.session_id) ?? 0) + 1)
  }

  const absentBySession: Record<string, AttendanceAbsentMember[]> = {}
  for (const session of elapsedSessions) {
    absentBySession[session.id] = attendees
      .filter((attendee) => !isPresent(session.id, attendee.id))
      .map(({ id, phap_danh, the_danh, sangha_type, m_rank, o_name }) => ({
        registrationId: id,
        phapDanh: phap_danh,
        theDanh: the_danh,
        sanghaType: sangha_type,
        giaoPhamHePhaiRank: m_rank,
        orgUnitName: o_name,
      }))
  }

  return {
    officialCount: attendees.length,
    elapsedSessionCount: elapsedSessions.length,
    totalSessionCount: sessions.length,
    averageRate: rates.length === 0 ? null : rates.reduce((sum, value) => sum + value, 0) / rates.length,
    belowThresholdCount: rates.filter((value) => value < BELOW_THRESHOLD_RATE).length,
    sessions: sessions.map((session) =>
      toSessionSummary(session, presentBySession.get(session.id) ?? 0, attendees.length, now),
    ),
    members,
    absentBySession,
  }
}

export const retreatAttendanceRoutes: Record<string, DataRoute> = {
  'attendance/my-assignments': (_body, ctx) => myAssignments(ctx),
  'attendance/scan': route(
    (body) => ({
      retreatId: stringField(body, 'retreatId'),
      sessionId: stringField(body, 'sessionId'),
      method: 'qr' as const,
      lookup: { by: 'qr_token' as const, value: stringField(body, 'qrToken') },
    }),
    record,
  ),
  'attendance/mark': route(
    (body) => ({
      retreatId: stringField(body, 'retreatId'),
      sessionId: stringField(body, 'sessionId'),
      method: 'name' as const,
      lookup: { by: 'id' as const, value: stringField(body, 'registrationId') },
    }),
    record,
  ),
  'attendance/search': route(
    (body) => ({
      retreatId: stringField(body, 'retreatId'),
      sessionId: stringField(body, 'sessionId'),
      q: stringField(body, 'q'),
    }),
    search,
  ),
  'attendance/set': route(
    (body) => ({
      retreatId: stringField(body, 'retreatId'),
      sessionId: stringField(body, 'sessionId'),
      registrationId: stringField(body, 'registrationId'),
      present: requiredBooleanField(body, 'present'),
    }),
    setAttendance,
  ),
  'attendance/stats': route(
    (body) => ({
      retreatId: stringField(body, 'retreatId'),
      orgUnitId: optionalStringField(body, 'orgUnitId'),
    }),
    stats,
  ),
}
