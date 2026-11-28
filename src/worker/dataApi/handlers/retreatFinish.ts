import { canWriteDirectory, directoryOrgOk, isHePhaiScope, type Caller } from '#/domain/authz/caller'
import { canActOnOrgPart } from '#/domain/authz/registrations'
import { canManageRetreat, canViewRetreat } from '#/domain/authz/retreats'
import { DomainError } from '#/domain/errors'
import { isoToGmt7Date } from '#/domain/gmt7Date'
import type { MemberRetreatHistory } from '#/domain/memberRetreatHistory'
import type { Retreat } from '#/domain/retreat'
import type { RetreatAction } from '#/domain/retreatAction'
import { RETREAT_ATTENDEE_ORDER_SQL } from '#/domain/retreatAttendeeSort'
import {
  assertCanFinishRetreat,
  computeFinishOutcomes,
  type FinishPreviewResult,
  type FinishSummary,
  type FinishSummaryMemberRow,
  type FinishSummaryOrgRow,
  type FinishSummarySessionRow,
} from '#/domain/retreatFinish'
import type { RegistrationParticipation } from '#/domain/retreatRegistration'
import type { RetreatReportMeta, RetreatReportSummary } from '#/domain/retreatReport'
import type { RetreatSession } from '#/domain/retreatSession'
import { isSessionElapsed } from '#/domain/retreatSessionPick'
import type { SanghaType } from '#/domain/types'
import type { DataContext } from '../context'
import { stringField } from '../input'
import { authorize, type Versioned } from '../records'
import { route, type DataRoute } from '../route'
import { retreatFromRow, retreatToRow, type RetreatRow } from '../rows/retreat'
import { retreatSessionFromRow, type RetreatSessionRow } from '../rows/retreatSession'
import {
  conflictGuard,
  insertStatement,
  newRecordId,
  runBatch,
  selectAll,
  selectFirst,
  updateVersionedRowsStatements,
  updateVersionedStatement,
} from '../sql'

// Phase 9: finish preview / finish / summary / report rows / member history (R43–R46, R49–R50, AC37–AC40).

const COUNTED_PARTICIPATION_SQL = `('official', 'completed', 'not_passed')`

type StoredRetreat = { retreat: Retreat; version: number }

type AttendeeRow = {
  id: string
  version: number
  member_id: string
  org_unit_id: string
  participation: RegistrationParticipation | null
  status: string
  sangha_type: SanghaType
  m_rank: string | null
  phap_danh: string | null
  the_danh: string | null
  o_name: string
  o_sort_order: number
}

type CountRow = {
  org_unit_id: string
  o_name: string
  o_sort_order: number
  registered: number
  approved: number
}

type HistoryRow = {
  id: string
  member_id: string
  retreat_id: string
  type: string
  loai: string
  name: string
  start_date: string | null
  end_date: string | null
  rate: number | null
  certificate_number: string | null
  created_at: string
}

const ATTENDEE_SELECT = `
  r.id, r.version, r.member_id, r.org_unit_id, r.participation, r.status,
  m.sangha_type, m.giao_pham_he_phai_rank AS m_rank,
  json_extract(m.data, '$.phapDanh') AS phap_danh,
  json_extract(m.data, '$.theDanh') AS the_danh,
  o.name AS o_name, o.sort_order AS o_sort_order
`

async function readRetreat(db: D1Database, id: string): Promise<StoredRetreat> {
  const row = await selectFirst<Versioned<RetreatRow>>(db, 'SELECT * FROM retreats WHERE id = ?', [id])
  if (!row) throw new DomainError('NOT_FOUND', 'Retreat not found')
  return { retreat: retreatFromRow(row), version: row.version }
}

async function readSessions(db: D1Database, retreatId: string): Promise<RetreatSession[]> {
  const rows = await selectAll<RetreatSessionRow>(
    db,
    `SELECT * FROM retreat_sessions WHERE retreat_id = ? ORDER BY date, start_time, id`,
    [retreatId],
  )
  return rows.map(retreatSessionFromRow)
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

function retreatDates(retreat: Retreat): { startDate: string | null; endDate: string | null } {
  return {
    startDate: isoToGmt7Date(retreat.thoiGianBatDau) || null,
    endDate: isoToGmt7Date(retreat.thoiGianKetThuc) || null,
  }
}

async function loadCountedAttendees(db: D1Database, retreatId: string): Promise<AttendeeRow[]> {
  return selectAll<AttendeeRow>(
    db,
    `SELECT ${ATTENDEE_SELECT}
     FROM retreat_registrations r
     JOIN members m ON m.id = r.member_id
     JOIN org_units o ON o.id = r.org_unit_id
     WHERE r.retreat_id = ? AND r.participation IN ${COUNTED_PARTICIPATION_SQL}
     ORDER BY ${RETREAT_ATTENDEE_ORDER_SQL}`,
    [retreatId],
  )
}

async function loadAttendance(
  db: D1Database,
  retreatId: string,
): Promise<Array<{ registration_id: string; session_id: string; present: number }>> {
  return selectAll(
    db,
    `SELECT registration_id, session_id, present FROM retreat_attendance WHERE retreat_id = ?`,
    [retreatId],
  )
}

async function loadCertNumbers(
  db: D1Database,
  retreatId: string,
): Promise<Map<string, string>> {
  const rows = await selectAll<{ registration_id: string; number: string }>(
    db,
    `SELECT registration_id, number FROM retreat_certificates WHERE retreat_id = ?`,
    [retreatId],
  )
  return new Map(rows.map((row) => [row.registration_id, row.number]))
}

function computeForRetreat(
  retreat: Retreat,
  sessions: RetreatSession[],
  attendees: AttendeeRow[],
  attendance: Array<{ registration_id: string; session_id: string; present: number }>,
  nowIso: string,
) {
  const dates = retreatDates(retreat)
  return computeFinishOutcomes({
    sessions: sessions.map((session) => ({
      id: session.id,
      elapsed: isSessionElapsed(session, nowIso),
    })),
    registrations: attendees.map((row, sortIndex) => ({
      registrationId: row.id,
      memberId: row.member_id,
      orgUnitId: row.org_unit_id,
      participation: row.participation,
      phapDanh: row.phap_danh,
      theDanh: row.the_danh,
      sanghaType: row.sangha_type,
      giaoPhamHePhaiRank: row.m_rank,
      orgUnitName: row.o_name,
      sortIndex,
    })),
    attendance: attendance.map((row) => ({
      registrationId: row.registration_id,
      sessionId: row.session_id,
      present: row.present === 1,
    })),
    certificate: retreat.certificate,
    retreat: {
      id: retreat.id,
      name: retreat.name,
      type: retreat.type,
      loai: retreat.loai,
      code: retreat.code,
      startDate: dates.startDate,
      endDate: dates.endDate,
      diaDiem: retreat.diaDiem,
    },
    nowIso,
  })
}

async function finishPreview(
  ctx: DataContext,
  input: { retreatId: string },
): Promise<FinishPreviewResult> {
  const { retreat } = await readRetreat(ctx.db, input.retreatId)
  authorize(canManageRetreat(ctx.caller, retreat))
  assertCanFinishRetreat(retreat.status)
  const [sessions, attendees, attendance] = await Promise.all([
    readSessions(ctx.db, retreat.id),
    loadCountedAttendees(ctx.db, retreat.id),
    loadAttendance(ctx.db, retreat.id),
  ])
  const { preview } = computeForRetreat(retreat, sessions, attendees, attendance, ctx.now)
  return { preview }
}

async function finish(ctx: DataContext, input: { retreatId: string }): Promise<{ retreat: Retreat }> {
  const { db, caller } = ctx
  const stored = await readRetreat(db, input.retreatId)
  const { retreat } = stored
  authorize(canManageRetreat(caller, retreat))
  assertCanFinishRetreat(retreat.status)

  const [sessions, attendees, attendance] = await Promise.all([
    readSessions(db, retreat.id),
    loadCountedAttendees(db, retreat.id),
    loadAttendance(db, retreat.id),
  ])
  const { preview, outcomes } = computeForRetreat(retreat, sessions, attendees, attendance, ctx.now)
  const byId = new Map(attendees.map((row) => [row.id, row]))
  const dates = retreatDates(retreat)

  const finished: Retreat = {
    ...retreat,
    status: 'finished',
    finishedAt: ctx.now,
    updatedAt: ctx.now,
  }

  const completed = outcomes
    .filter((o) => o.participation === 'completed')
    .map((o) => {
      const row = byId.get(o.registrationId)!
      return { id: row.id, version: row.version }
    })
  const notPassed = outcomes
    .filter((o) => o.participation === 'not_passed')
    .map((o) => {
      const row = byId.get(o.registrationId)!
      return { id: row.id, version: row.version }
    })
  const historyRows = outcomes.filter((o) => o.writeHistory)
  const certRows = outcomes.filter((o) => o.certificateNumber != null && o.certificateData != null)

  await runBatch(db, [
    // Must still be finalized at the read version; same official set as computed.
    db
      .prepare(
        `INSERT INTO write_conflicts SELECT 1 WHERE NOT EXISTS (
           SELECT 1 FROM retreats WHERE id = ? AND status = 'finalized' AND version = ?)
           OR (SELECT COUNT(*) FROM retreat_registrations
               WHERE retreat_id = ? AND participation IN ${COUNTED_PARTICIPATION_SQL}) <> ?`,
      )
      .bind(input.retreatId, stored.version, input.retreatId, attendees.length),
    updateVersionedStatement(db, 'retreats', retreatToRow(finished), stored.version),
    conflictGuard(db),
    ...updateVersionedRowsStatements(
      db,
      'retreat_registrations',
      { participation: 'completed', updated_at: ctx.now },
      completed,
    ),
    ...updateVersionedRowsStatements(
      db,
      'retreat_registrations',
      { participation: 'not_passed', updated_at: ctx.now },
      notPassed,
    ),
    ...historyRows.map((person) =>
      insertStatement(db, 'member_retreat_history', {
        id: newRecordId(),
        member_id: person.memberId,
        retreat_id: retreat.id,
        type: retreat.type,
        loai: retreat.loai,
        name: retreat.name,
        start_date: dates.startDate,
        end_date: dates.endDate,
        rate: person.rate,
        certificate_number: person.certificateNumber,
        created_at: ctx.now,
      }),
    ),
    ...certRows.map((person) =>
      insertStatement(db, 'retreat_certificates', {
        number: person.certificateNumber!,
        retreat_id: retreat.id,
        registration_id: person.registrationId,
        member_id: person.memberId,
        issued_at: ctx.now,
        data: JSON.stringify(person.certificateData),
      }),
    ),
    actionInsert(ctx, {
      retreatId: retreat.id,
      orgUnitId: null,
      action: 'finish',
      note: null,
      data: {
        historyCount: preview.historyCount,
        passedCount: preview.passedCount,
        notPassedCount: preview.notPassedCount,
        certificateCount: preview.certificateCount,
        futureSessionCount: preview.futureSessionCount,
        elapsedSessionCount: preview.elapsedSessionCount,
      },
    }),
  ])

  return { retreat: finished }
}

function average(rates: number[]): number | null {
  if (rates.length === 0) return null
  return rates.reduce((sum, value) => sum + value, 0) / rates.length
}

function scopeOrgUnit(caller: Caller, retreat: Retreat): string | null {
  authorize(canViewRetreat(caller, retreat) && canWriteDirectory(caller))
  const orgUnitId = isHePhaiScope(caller) ? null : (caller?.claims?.orgUnitId ?? null)
  if (orgUnitId === null) {
    authorize(isHePhaiScope(caller))
    return null
  }
  authorize(canActOnOrgPart(caller, retreat, orgUnitId))
  return orgUnitId
}

/**
 * Rates freeze at finish: use `finishedAt` as the clock so future sessions that
 * later become elapsed do not change the tab / Excel numbers (AC40).
 */
function rateClock(retreat: Retreat, now: string): string {
  return retreat.status === 'finished' && retreat.finishedAt ? retreat.finishedAt : now
}

async function buildSummary(ctx: DataContext, retreatId: string): Promise<FinishSummary> {
  const { retreat } = await readRetreat(ctx.db, retreatId)
  // Summary is visible to anyone who can view the retreat (tab).
  authorize(canViewRetreat(ctx.caller, retreat))
  const orgScope = scopeOrgUnit(ctx.caller, retreat)

  const [sessions, allAttendees, attendance, certs, counts] = await Promise.all([
    readSessions(ctx.db, retreat.id),
    loadCountedAttendees(ctx.db, retreat.id),
    loadAttendance(ctx.db, retreat.id),
    loadCertNumbers(ctx.db, retreat.id),
    selectAll<CountRow>(
      ctx.db,
      `SELECT r.org_unit_id, o.name AS o_name, o.sort_order AS o_sort_order,
              COUNT(*) AS registered,
              COALESCE(SUM(r.status = 'approved'), 0) AS approved
       FROM retreat_registrations r
       JOIN org_units o ON o.id = r.org_unit_id
       WHERE r.retreat_id = ? AND r.status <> 'cancelled'
       GROUP BY r.org_unit_id, o.name, o.sort_order`,
      [retreat.id],
    ),
  ])

  const attendees =
    orgScope === null ? allAttendees : allAttendees.filter((row) => row.org_unit_id === orgScope)
  const attendeeById = new Map(attendees.map((row) => [row.id, row]))
  const dates = retreatDates(retreat)
  const clock = rateClock(retreat, ctx.now)
  const rateSessions = sessions.filter((session) => isSessionElapsed(session, clock))

  const presentKeys = new Set(
    attendance
      .filter((row) => row.present === 1)
      .map((row) => `${row.session_id}|${row.registration_id}`),
  )
  const isPresent = (sessionId: string, registrationId: string) =>
    presentKeys.has(`${sessionId}|${registrationId}`)

  const members: FinishSummaryMemberRow[] = attendees.map((row) => {
    const presentBySession: Record<string, boolean> = {}
    for (const session of sessions) {
      presentBySession[session.id] = isPresent(session.id, row.id)
    }
    const presentCount = rateSessions.filter((session) => presentBySession[session.id]).length
    const rate = rateSessions.length === 0 ? null : presentCount / rateSessions.length
    return {
      registrationId: row.id,
      orgUnitName: row.o_name,
      phapDanh: row.phap_danh,
      theDanh: row.the_danh,
      participation: row.participation,
      presentBySession,
      presentCount,
      elapsedSessionCount: rateSessions.length,
      rate,
      certificateNumber: certs.get(row.id) ?? null,
    }
  })

  const orgMap = new Map<string, FinishSummaryOrgRow>()
  for (const count of counts) {
    if (orgScope !== null && count.org_unit_id !== orgScope) continue
    orgMap.set(count.org_unit_id, {
      orgUnitId: count.org_unit_id,
      orgUnitName: count.o_name,
      orgUnitSortOrder: count.o_sort_order,
      registeredCount: count.registered,
      approvedCount: count.approved,
      officialCount: 0,
      presentCount: 0,
      passedCount: 0,
      certificateCount: 0,
      averageRate: null,
    })
  }
  for (const row of attendees) {
    let org = orgMap.get(row.org_unit_id)
    if (!org) {
      org = {
        orgUnitId: row.org_unit_id,
        orgUnitName: row.o_name,
        orgUnitSortOrder: row.o_sort_order,
        registeredCount: 0,
        approvedCount: 0,
        officialCount: 0,
        presentCount: 0,
        passedCount: 0,
        certificateCount: 0,
        averageRate: null,
      }
      orgMap.set(row.org_unit_id, org)
    }
    org.officialCount += 1
  }
  const ratesByOrg = new Map<string, number[]>()
  for (const member of members) {
    const attendee = attendeeById.get(member.registrationId)
    if (!attendee) continue
    const org = orgMap.get(attendee.org_unit_id)
    if (!org) continue
    if (member.presentCount >= 1 || sessions.length === 0) org.presentCount += 1
    if (member.participation === 'completed') org.passedCount += 1
    if (member.certificateNumber) org.certificateCount += 1
    if (member.rate !== null) {
      const list = ratesByOrg.get(attendee.org_unit_id) ?? []
      list.push(member.rate)
      ratesByOrg.set(attendee.org_unit_id, list)
    }
  }
  for (const [orgId, rates] of ratesByOrg) {
    const org = orgMap.get(orgId)
    if (org) org.averageRate = average(rates)
  }

  const orgs = [...orgMap.values()].sort(
    (a, b) => a.orgUnitSortOrder - b.orgUnitSortOrder || a.orgUnitId.localeCompare(b.orgUnitId),
  )

  const officialCount = attendees.length
  const presentBySessionCount = new Map<string, number>()
  for (const row of attendees) {
    for (const session of sessions) {
      if (!isPresent(session.id, row.id)) continue
      presentBySessionCount.set(session.id, (presentBySessionCount.get(session.id) ?? 0) + 1)
    }
  }
  const sessionRows: FinishSummarySessionRow[] = sessions.map((session) => {
    const presentCount = presentBySessionCount.get(session.id) ?? 0
    return {
      sessionId: session.id,
      date: session.date,
      buoi: session.buoi,
      startTime: session.startTime,
      endTime: session.endTime,
      noiDung: session.noiDung,
      presentCount,
      officialCount,
      rate: officialCount === 0 ? null : presentCount / officialCount,
    }
  })

  const memberRates = members.flatMap((m) => (m.rate === null ? [] : [m.rate]))
  const registeredCount = orgs.reduce((sum, row) => sum + row.registeredCount, 0)
  const approvedCount = orgs.reduce((sum, row) => sum + row.approvedCount, 0)

  return {
    retreat: {
      id: retreat.id,
      name: retreat.name,
      type: retreat.type,
      loai: retreat.loai,
      code: retreat.code,
      diaDiem: retreat.diaDiem,
      startDate: dates.startDate,
      endDate: dates.endDate,
      status: retreat.status,
      certificate: {
        enabled: retreat.certificate.enabled,
        minRatePct: retreat.certificate.minRatePct,
      },
    },
    registeredCount,
    approvedCount,
    officialCount,
    presentCount: members.filter((m) => m.presentCount >= 1 || sessions.length === 0).length,
    passedCount: members.filter((m) => m.participation === 'completed').length,
    certificateCount: members.filter((m) => m.certificateNumber != null).length,
    averageRate: average(memberRates),
    orgs,
    sessions: sessionRows,
    members,
  }
}

async function finishSummary(
  ctx: DataContext,
  input: { retreatId: string },
): Promise<FinishSummary> {
  return buildSummary(ctx, input.retreatId)
}

async function reportRows(
  ctx: DataContext,
  input: { retreatId: string },
): Promise<{ meta: RetreatReportMeta; summary: RetreatReportSummary }> {
  const summary = await buildSummary(ctx, input.retreatId)
  const meta: RetreatReportMeta = {
    name: summary.retreat.name,
    type: summary.retreat.type,
    loai: summary.retreat.loai,
    diaDiem: summary.retreat.diaDiem,
    startDate: summary.retreat.startDate,
    endDate: summary.retreat.endDate,
    code: summary.retreat.code,
  }
  return {
    meta,
    summary: {
      registeredCount: summary.registeredCount,
      approvedCount: summary.approvedCount,
      officialCount: summary.officialCount,
      presentCount: summary.presentCount,
      passedCount: summary.passedCount,
      certificateCount: summary.certificateCount,
      averageRate: summary.averageRate,
      orgs: summary.orgs,
      sessions: summary.sessions,
      members: summary.members,
    },
  }
}

function historyFromRow(row: HistoryRow): MemberRetreatHistory {
  return {
    id: row.id,
    memberId: row.member_id,
    retreatId: row.retreat_id,
    type: row.type as MemberRetreatHistory['type'],
    loai: row.loai as MemberRetreatHistory['loai'],
    name: row.name,
    startDate: row.start_date,
    endDate: row.end_date,
    rate: row.rate,
    certificateNumber: row.certificate_number,
    createdAt: row.created_at,
  }
}

async function listByMember(
  ctx: DataContext,
  input: { memberId: string },
): Promise<{ items: MemberRetreatHistory[] }> {
  authorize(canWriteDirectory(ctx.caller))
  const member = await selectFirst<{ id: string; org_unit_id: string }>(
    ctx.db,
    'SELECT id, org_unit_id FROM members WHERE id = ?',
    [input.memberId],
  )
  if (!member) throw new DomainError('NOT_FOUND', 'Member not found')
  authorize(directoryOrgOk(ctx.caller, member.org_unit_id))

  const rows = await selectAll<HistoryRow>(
    ctx.db,
    `SELECT * FROM member_retreat_history
     WHERE member_id = ?
     ORDER BY start_date DESC, id`,
    [input.memberId],
  )
  return { items: rows.map(historyFromRow) }
}

export const retreatFinishRoutes: Record<string, DataRoute> = {
  'retreats/finish-preview': route((body) => ({ retreatId: stringField(body, 'retreatId') }), finishPreview),
  'retreats/finish': route((body) => ({ retreatId: stringField(body, 'retreatId') }), finish),
  'retreats/finish-summary': route((body) => ({ retreatId: stringField(body, 'retreatId') }), finishSummary),
  'retreat-report/rows': route((body) => ({ retreatId: stringField(body, 'retreatId') }), reportRows),
  'retreat-history/list-by-member': route(
    (body) => ({ memberId: stringField(body, 'memberId') }),
    listByMember,
  ),
}
