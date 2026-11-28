import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  anon,
  gdAdmin,
  hePhaiAdmin,
  hePhaiRetreatDraft,
  kiemSoat,
  memberDraft,
  registrationDraft,
  retreatDraft,
  signedIn,
} from '#/domain/authz/testFixtures'
import type {
  AttendanceAssignment,
  AttendanceScanResult,
  AttendanceSearchHit,
  AttendanceStats,
  RetreatAttendance,
} from '#/domain/retreatAttendance'
import type { Retreat } from '#/domain/retreat'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type { RetreatSession } from '#/domain/retreatSession'
import type { Member } from '#/domain/types'
import { memberToRow } from '../rows/member'
import { registrationToRow } from '../rows/registration'
import { retreatToRow } from '../rows/retreat'
import { retreatSessionToRow } from '../rows/retreatSession'
import { clearData, insertStatement } from '../test/db'
import { callData, expectDomainError, fullTableScans, queryPlansOf } from '../test/callData'

const HP = 'r-hp-att'
const GD = 'r-gd-att'
const OTHER = 'r-other-att'
// 10:00 on 2026-07-25 in GMT+7.
const NOW = '2026-07-25T03:00:00.000Z'
const EARLIER = '2026-07-25T01:30:00.000Z'

const staff = signedIn('staff-1', {}, 'Staff-1@Test.local')
const strangerStaff = signedIn('staff-2', {}, 'staff-2@test.local')
const nobody = signedIn('nobody')
const kiemSoatStaff = signedIn('ks-staff', { role: 'kiem_soat', orgUnitId: 'gd-i' }, 'ks-staff@test.local')
const gdIiAdmin = signedIn('gd-ii-admin', { role: 'giao_doan_admin', orgUnitId: 'gd-ii' })

const finalizedHePhai = (overrides: Partial<Retreat> = {}) =>
  hePhaiRetreatDraft({ id: HP, code: 'hpa', status: 'finalized', name: 'Khoa HP', finalizedAt: NOW, ...overrides })

const finalizedGiaoDoan = (overrides: Partial<Retreat> = {}) =>
  retreatDraft({ id: GD, code: 'gda', status: 'finalized', name: 'Khoa GD', finalizedAt: NOW, ...overrides })

async function seed(table: string, rows: Record<string, never>[]): Promise<void> {
  if (rows.length === 0) return
  await env.DB.batch(rows.map((row) => insertStatement(table, row)))
}
const seedRetreats = (...retreats: Retreat[]) => seed('retreats', retreats.map(retreatToRow) as never)

const sessionIds = (retreatId: string) => ({
  past: `${retreatId}-past`,
  now: `${retreatId}-now`,
  later: `${retreatId}-later`,
  next: `${retreatId}-next`,
})

/** Yesterday, this morning (10:00 falls inside), this afternoon, tomorrow. */
async function seedSessions(retreatId: string): Promise<ReturnType<typeof sessionIds>> {
  const ids = sessionIds(retreatId)
  const session = (id: string, date: string, buoi: RetreatSession['buoi'], startTime: string, endTime: string) =>
    retreatSessionToRow({ id, retreatId, date, buoi, startTime, endTime, noiDung: '' })
  await seed('retreat_sessions', [
    session(ids.past, '2026-07-24', 'sang', '08:00', '11:00'),
    session(ids.now, '2026-07-25', 'sang', '08:00', '11:00'),
    session(ids.later, '2026-07-25', 'chieu', '14:00', '17:00'),
    session(ids.next, '2026-07-26', 'sang', '08:00', '11:00'),
  ] as never)
  return ids
}

const seedStaff = (retreatId: string, ...emails: string[]) =>
  seed(
    'retreat_staff',
    emails.map((email) => ({ retreat_id: retreatId, email, added_by: 'hp-admin', added_at: NOW })) as never,
  )

let seq = 0

async function official(
  retreatId: string,
  orgUnitId: string,
  member: Partial<Member> = {},
  registration: Partial<RetreatRegistration> = {},
): Promise<RetreatRegistration> {
  seq += 1
  const person = memberDraft({
    orgUnitId,
    cccd: String(500000000000 + seq),
    phapDanh: `Phap ${seq}`,
    theDanh: `The ${seq}`,
    ...member,
  })
  const row = registrationDraft({
    retreatId,
    memberId: person.id,
    orgUnitId,
    status: 'approved',
    participation: 'official',
    qrToken: registration.qrToken === undefined ? `${seq.toString(16).padStart(8, '0')}${'b'.repeat(56)}` : registration.qrToken,
    approvedBy: 'hp-admin',
    approvedAt: NOW,
    ...registration,
  })
  await seed('members', [memberToRow(person)] as never)
  await seed('retreat_registrations', [registrationToRow(row)] as never)
  return row
}

const withdrawn = (retreatId: string, orgUnitId: string) =>
  official(retreatId, orgUnitId, {}, { participation: 'withdrawn', withdrawReason: 'x' })

async function seedPresent(
  retreatId: string,
  sessionId: string,
  registrationId: string,
  present = true,
  method: 'qr' | 'name' | 'manual' = 'qr',
): Promise<void> {
  await seed('retreat_attendance', [
    {
      id: `a-${sessionId}-${registrationId}`,
      retreat_id: retreatId,
      session_id: sessionId,
      registration_id: registrationId,
      present: present ? 1 : 0,
      method,
      recorded_by: 'seed',
      recorded_at: '2026-07-24T02:00:00.000Z',
      version: 1,
    },
  ] as never)
}

async function attendanceRows(sessionId: string) {
  const { results } = await env.DB.prepare(
    `SELECT registration_id, present, method, recorded_by, recorded_at, version
     FROM retreat_attendance WHERE session_id = ?`,
  )
    .bind(sessionId)
    .all<{
      registration_id: string
      present: number
      method: string
      recorded_by: string
      recorded_at: string
      version: number
    }>()
  return results
}

async function lastAction(retreatId: string) {
  return env.DB.prepare(
    'SELECT action, actor, org_unit_id, data FROM retreat_actions WHERE retreat_id = ? ORDER BY at DESC, id DESC LIMIT 1',
  )
    .bind(retreatId)
    .first<{ action: string; actor: string; org_unit_id: string | null; data: string | null }>()
}

const scan = (retreatId: string, sessionId: string, qrToken: string, caller = staff, now = NOW) =>
  callData<AttendanceScanResult>('attendance/scan', { retreatId, sessionId, qrToken }, caller, now)

const mark = (retreatId: string, sessionId: string, registrationId: string, caller = staff) =>
  callData<AttendanceScanResult>('attendance/mark', { retreatId, sessionId, registrationId }, caller)

const setPresent = (
  retreatId: string,
  sessionId: string,
  registrationId: string,
  present: boolean,
  caller = hePhaiAdmin,
) => callData<RetreatAttendance>('attendance/set', { retreatId, sessionId, registrationId, present }, caller)

beforeEach(async () => {
  await clearData()
  seq = 0
})

describe('attendance assignment (R36, AC30)', () => {
  it('forbids anon, unassigned and other-retreat staff from scan, mark and search', async () => {
    await seedRetreats(finalizedHePhai(), finalizedHePhai({ id: OTHER, code: 'oth' }))
    const ids = await seedSessions(HP)
    await seedStaff(OTHER, 'staff-2@test.local')
    const reg = await official(HP, 'gd-i')

    for (const caller of [anon, nobody, strangerStaff, hePhaiAdmin, kiemSoat]) {
      await expectDomainError(scan(HP, ids.now, reg.qrToken!, caller), 'FORBIDDEN')
      await expectDomainError(mark(HP, ids.now, reg.id, caller), 'FORBIDDEN')
      await expectDomainError(
        callData('attendance/search', { retreatId: HP, sessionId: ids.now, q: 'Phap' }, caller),
        'FORBIDDEN',
      )
    }
    expect(await attendanceRows(ids.now)).toEqual([])
  })

  it('lists only the finalized retreats the caller email is staff of, with today sessions', async () => {
    await seedRetreats(
      finalizedHePhai(),
      finalizedGiaoDoan(),
      finalizedHePhai({ id: OTHER, code: 'oth' }),
      retreatDraft({ id: 'r-open-att', code: 'opn', status: 'open' }),
      hePhaiRetreatDraft({ id: 'r-done-att', code: 'dne', status: 'finished', finishedAt: NOW }),
    )
    const hp = await seedSessions(HP)
    await seedSessions(OTHER)
    await seedStaff(HP, 'staff-1@test.local')
    await seedStaff(GD, 'staff-1@test.local')
    await seedStaff(OTHER, 'staff-2@test.local')
    await seedStaff('r-open-att', 'staff-1@test.local')
    await seedStaff('r-done-att', 'staff-1@test.local')
    const a = await official(HP, 'gd-i')
    await official(HP, 'gd-ii')
    await withdrawn(HP, 'gd-i')
    await seedPresent(HP, hp.now, a.id)

    const { items } = await callData<{ items: AttendanceAssignment[] }>('attendance/my-assignments', {}, staff)
    expect(items.map((item) => item.retreatId).sort()).toEqual([GD, HP].sort())
    const own = items.find((item) => item.retreatId === HP)!
    expect(own.status).toBe('finalized')
    expect(own.currentSessionId).toBe(hp.now)
    expect(own.todaySessions.map((session) => session.id)).toEqual([hp.now, hp.later])
    expect(own.todaySessions[0]).toMatchObject({ presentCount: 1, totalCount: 2, rate: 0.5, elapsed: true })
    expect(own.todaySessions[1]).toMatchObject({ presentCount: 0, totalCount: 2, elapsed: false })
    expect(items.find((item) => item.retreatId === GD)).toMatchObject({
      todaySessions: [],
      currentSessionId: null,
    })

    const none = await callData<{ items: AttendanceAssignment[] }>('attendance/my-assignments', {}, nobody)
    expect(none.items).toEqual([])
    await expectDomainError(callData('attendance/my-assignments', {}, anon), 'FORBIDDEN')
  })

  it('has no current session outside the 30 minute window', async () => {
    await seedRetreats(finalizedHePhai())
    await seedSessions(HP)
    await seedStaff(HP, 'staff-1@test.local')
    const early = await callData<{ items: AttendanceAssignment[] }>(
      'attendance/my-assignments',
      {},
      staff,
      '2026-07-25T00:00:00.000Z',
    )
    expect(early.items[0]?.currentSessionId).toBeNull()
    const soon = await callData<{ items: AttendanceAssignment[] }>('attendance/my-assignments', {}, staff, EARLIER)
    expect(soon.items[0]?.currentSessionId).toBe(sessionIds(HP).now)
  })
})

describe('attendance/scan (R37, R39, AC32)', () => {
  it('records once with method qr; a rescan reports already and keeps the count', async () => {
    await seedRetreats(finalizedHePhai())
    const ids = await seedSessions(HP)
    await seedStaff(HP, 'staff-1@test.local')
    const a = await official(HP, 'gd-i')
    await official(HP, 'gd-ii')
    await withdrawn(HP, 'gd-i')

    const first = await scan(HP, ids.now, a.qrToken!)
    expect(first).toMatchObject({
      status: 'recorded',
      recordedAt: NOW,
      alreadyAt: null,
      presentCount: 1,
      totalCount: 2,
      member: { registrationId: a.id, phapDanh: 'Phap 1', theDanh: 'The 1', sanghaType: 'tang' },
    })
    expect(await attendanceRows(ids.now)).toEqual([
      { registration_id: a.id, present: 1, method: 'qr', recorded_by: 'staff-1', recorded_at: NOW, version: 1 },
    ])

    const later = '2026-07-25T03:20:00.000Z'
    const again = await scan(HP, ids.now, a.qrToken!, staff, later)
    expect(again).toMatchObject({
      status: 'already',
      alreadyAt: NOW,
      recordedAt: null,
      presentCount: 1,
      totalCount: 2,
      member: { registrationId: a.id },
    })
    expect(await attendanceRows(ids.now)).toHaveLength(1)
  })

  it('lets kiem_soat scan when their email is on the staff list', async () => {
    await seedRetreats(finalizedHePhai())
    const ids = await seedSessions(HP)
    await seedStaff(HP, 'ks-staff@test.local')
    const a = await official(HP, 'gd-i')
    const result = await scan(HP, ids.now, a.qrToken!, kiemSoatStaff)
    expect(result.status).toBe('recorded')
    expect((await attendanceRows(ids.now))[0]?.recorded_by).toBe('ks-staff')
  })

  it('re-records an attendee an organizer had set absent', async () => {
    await seedRetreats(finalizedHePhai())
    const ids = await seedSessions(HP)
    await seedStaff(HP, 'staff-1@test.local')
    const a = await official(HP, 'gd-i')
    await seedPresent(HP, ids.now, a.id, false, 'manual')

    expect((await scan(HP, ids.now, a.qrToken!)).status).toBe('recorded')
    expect(await attendanceRows(ids.now)).toEqual([
      { registration_id: a.id, present: 1, method: 'qr', recorded_by: 'staff-1', recorded_at: NOW, version: 2 },
    ])
  })

  it('reports invalid, withdrawn and not_in_retreat without recording', async () => {
    await seedRetreats(finalizedHePhai(), finalizedHePhai({ id: OTHER, code: 'oth' }))
    const ids = await seedSessions(HP)
    await seedStaff(HP, 'staff-1@test.local')
    await official(HP, 'gd-i')
    const gone = await official(HP, 'gd-i', {}, { participation: 'withdrawn', withdrawReason: 'x' })
    const foreign = await official(OTHER, 'gd-i')

    expect(await scan(HP, ids.now, 'nope')).toMatchObject({ status: 'invalid', member: null, totalCount: 1 })
    expect(await scan(HP, ids.now, gone.qrToken!)).toMatchObject({
      status: 'withdrawn',
      member: { registrationId: gone.id },
      presentCount: 0,
    })
    expect(await scan(HP, ids.now, foreign.qrToken!)).toMatchObject({ status: 'not_in_retreat', member: null })
    expect(await attendanceRows(ids.now)).toEqual([])
  })

  it('refuses unless the retreat is finalized and the session is today and its own', async () => {
    await seedRetreats(
      finalizedHePhai(),
      finalizedHePhai({ id: 'r-open-att', code: 'opn', status: 'open', finalizedAt: null }),
      finalizedHePhai({ id: 'r-done-att', code: 'dne', status: 'finished', finishedAt: NOW }),
      finalizedHePhai({ id: OTHER, code: 'oth' }),
    )
    const hp = await seedSessions(HP)
    const open = await seedSessions('r-open-att')
    const done = await seedSessions('r-done-att')
    const other = await seedSessions(OTHER)
    await seedStaff(HP, 'staff-1@test.local')
    await seedStaff('r-open-att', 'staff-1@test.local')
    await seedStaff('r-done-att', 'staff-1@test.local')
    const reg = await official(HP, 'gd-i')

    await expectDomainError(scan('r-open-att', open.now, reg.qrToken!), 'INVALID_STATUS')
    await expectDomainError(scan('r-done-att', done.now, reg.qrToken!), 'INVALID_STATUS')
    await expectDomainError(mark('r-open-att', open.now, reg.id), 'INVALID_STATUS')
    await expectDomainError(scan(HP, hp.past, reg.qrToken!), 'INVALID_STATUS')
    await expectDomainError(scan(HP, hp.next, reg.qrToken!), 'INVALID_STATUS')
    await expectDomainError(scan(HP, other.now, reg.qrToken!), 'NOT_FOUND')
    await expectDomainError(scan(HP, 'missing', reg.qrToken!), 'NOT_FOUND')
    await expectDomainError(scan('missing', hp.now, reg.qrToken!), 'NOT_FOUND')
    await expectDomainError(
      callData('attendance/scan', { retreatId: HP, sessionId: hp.now }, staff),
      'INVALID_INPUT',
    )
  })
})

describe('attendance/search and mark (R39, AC33)', () => {
  it('finds official attendees by pháp danh / thế danh and marks one by name', async () => {
    await seedRetreats(finalizedHePhai())
    const ids = await seedSessions(HP)
    await seedStaff(HP, 'staff-1@test.local')
    const an = await official(HP, 'gd-i', { phapDanh: 'Thích An', theDanh: 'Nguyễn Văn A' })
    await official(HP, 'gd-ii', { phapDanh: 'Thích Bình', theDanh: 'Trần B' })
    await official(HP, 'gd-i', { phapDanh: 'Thích An Cư', theDanh: 'Lê C' }, { participation: 'withdrawn', qrToken: null })
    await seedPresent(HP, ids.past, an.id)

    const byPhapDanh = await callData<{ items: AttendanceSearchHit[] }>(
      'attendance/search',
      { retreatId: HP, sessionId: ids.now, q: 'thích an' },
      staff,
    )
    expect(byPhapDanh.items).toEqual([
      expect.objectContaining({ registrationId: an.id, phapDanh: 'Thích An', present: false, recordedAt: null }),
    ])
    const byTheDanh = await callData<{ items: AttendanceSearchHit[] }>(
      'attendance/search',
      { retreatId: HP, sessionId: ids.now, q: 'Trần' },
      staff,
    )
    expect(byTheDanh.items.map((hit) => hit.phapDanh)).toEqual(['Thích Bình'])
    const wildcard = await callData<{ items: AttendanceSearchHit[] }>(
      'attendance/search',
      { retreatId: HP, sessionId: ids.now, q: '%' },
      staff,
    )
    expect(wildcard.items).toEqual([])

    const marked = await mark(HP, ids.now, an.id)
    expect(marked).toMatchObject({ status: 'recorded', presentCount: 1, totalCount: 2, member: { registrationId: an.id } })
    expect((await attendanceRows(ids.now))[0]).toMatchObject({ method: 'name', recorded_by: 'staff-1' })

    const after = await callData<{ items: AttendanceSearchHit[] }>(
      'attendance/search',
      { retreatId: HP, sessionId: ids.now, q: 'Thích An' },
      staff,
    )
    expect(after.items[0]).toMatchObject({ present: true, recordedAt: NOW })
    expect((await mark(HP, ids.now, an.id)).status).toBe('already')
    await expectDomainError(
      callData('attendance/search', { retreatId: HP, sessionId: ids.now, q: '  ' }, staff),
      'INVALID_INPUT',
    )
  })

  it('marks withdrawn, unknown and foreign registrations without recording', async () => {
    await seedRetreats(finalizedHePhai(), finalizedHePhai({ id: OTHER, code: 'oth' }))
    const ids = await seedSessions(HP)
    await seedStaff(HP, 'staff-1@test.local')
    await official(HP, 'gd-i')
    const gone = await withdrawn(HP, 'gd-i')
    const foreign = await official(OTHER, 'gd-i')

    expect(await mark(HP, ids.now, gone.id)).toMatchObject({ status: 'withdrawn', member: { registrationId: gone.id } })
    expect(await mark(HP, ids.now, 'missing')).toMatchObject({ status: 'invalid', member: null })
    expect(await mark(HP, ids.now, foreign.id)).toMatchObject({ status: 'not_in_retreat', member: null })
    expect(await attendanceRows(ids.now)).toEqual([])
  })
})

describe('attendance/set (R40, AC33)', () => {
  it('lets an organizer correct an elapsed session and logs attendance_edit', async () => {
    await seedRetreats(finalizedGiaoDoan())
    const ids = await seedSessions(GD)
    const a = await official(GD, 'gd-i')

    const marked = await setPresent(GD, ids.past, a.id, true, gdAdmin)
    expect(marked).toMatchObject({
      retreatId: GD,
      sessionId: ids.past,
      registrationId: a.id,
      present: true,
      method: 'manual',
      recordedBy: 'gd-admin',
      recordedAt: NOW,
    })
    expect(await lastAction(GD)).toMatchObject({ action: 'attendance_edit', actor: 'gd-admin', org_unit_id: 'gd-i' })
    expect(JSON.parse((await lastAction(GD))!.data!)).toEqual({
      registrationId: a.id,
      sessionId: ids.past,
      present: true,
    })

    const cleared = await setPresent(GD, ids.past, a.id, false, gdAdmin)
    expect(cleared.present).toBe(false)
    expect(cleared.id).toBe(marked.id)
    expect(await attendanceRows(ids.past)).toEqual([
      { registration_id: a.id, present: 0, method: 'manual', recorded_by: 'gd-admin', recorded_at: NOW, version: 2 },
    ])

    // The session in progress counts as started.
    expect((await setPresent(GD, ids.now, a.id, true, gdAdmin)).present).toBe(true)
  })

  it('is organizer only and limited to the organizer scope', async () => {
    await seedRetreats(finalizedGiaoDoan(), finalizedHePhai())
    const gd = await seedSessions(GD)
    const hp = await seedSessions(HP)
    await seedStaff(GD, 'staff-1@test.local')
    const a = await official(GD, 'gd-i')
    const b = await official(HP, 'gd-i')

    await expectDomainError(setPresent(GD, gd.past, a.id, true, gdIiAdmin), 'FORBIDDEN')
    await expectDomainError(setPresent(GD, gd.past, a.id, true, staff), 'FORBIDDEN')
    await expectDomainError(setPresent(GD, gd.past, a.id, true, kiemSoat), 'FORBIDDEN')
    await expectDomainError(setPresent(GD, gd.past, a.id, true, anon), 'FORBIDDEN')
    await expectDomainError(setPresent(HP, hp.past, b.id, true, gdAdmin), 'FORBIDDEN')
    expect((await setPresent(HP, hp.past, b.id, true, hePhaiAdmin)).present).toBe(true)
    expect(await attendanceRows(gd.past)).toEqual([])
  })

  it('refuses future sessions, finished retreats, withdrawn and foreign registrations', async () => {
    await seedRetreats(
      finalizedGiaoDoan(),
      finalizedGiaoDoan({ id: 'r-done-att', code: 'dne', status: 'finished', finishedAt: NOW }),
    )
    const gd = await seedSessions(GD)
    const done = await seedSessions('r-done-att')
    const a = await official(GD, 'gd-i')
    const gone = await withdrawn(GD, 'gd-i')
    const finishedReg = await official('r-done-att', 'gd-i')

    await expectDomainError(setPresent(GD, gd.later, a.id, true, gdAdmin), 'INVALID_STATUS')
    await expectDomainError(setPresent(GD, gd.next, a.id, true, gdAdmin), 'INVALID_STATUS')
    await expectDomainError(setPresent('r-done-att', done.past, finishedReg.id, true, gdAdmin), 'INVALID_STATUS')
    await expectDomainError(setPresent(GD, gd.past, gone.id, true, gdAdmin), 'INVALID_STATUS')
    await expectDomainError(setPresent(GD, gd.past, finishedReg.id, true, gdAdmin), 'NOT_FOUND')
    await expectDomainError(setPresent(GD, gd.past, 'missing', true, gdAdmin), 'NOT_FOUND')
    await expectDomainError(setPresent(GD, done.past, a.id, true, gdAdmin), 'NOT_FOUND')
    await expectDomainError(
      callData('attendance/set', { retreatId: GD, sessionId: gd.past, registrationId: a.id }, gdAdmin),
      'INVALID_INPUT',
    )
    expect(await lastAction(GD)).toBeNull()
  })
})

describe('attendance/stats (R42, AC34)', () => {
  async function seedStatsScenario() {
    await seedRetreats(finalizedHePhai())
    const ids = await seedSessions(HP)
    const a = await official(HP, 'gd-i')
    const b = await official(HP, 'gd-ii')
    const c = await official(HP, 'gd-i')
    const gone = await withdrawn(HP, 'gd-i')
    await seedPresent(HP, ids.past, a.id)
    await seedPresent(HP, ids.now, a.id)
    await seedPresent(HP, ids.past, b.id)
    await seedPresent(HP, ids.past, gone.id)
    await seedPresent(HP, ids.now, gone.id)
    return { ids, a, b, c }
  }

  it('counts official attendees over elapsed sessions and leaves withdrawn out', async () => {
    const { ids, a, b, c } = await seedStatsScenario()
    const stats = await callData<AttendanceStats>('attendance/stats', { retreatId: HP }, hePhaiAdmin)

    expect(stats).toMatchObject({
      officialCount: 3,
      elapsedSessionCount: 2,
      totalSessionCount: 4,
      averageRate: 0.5,
      belowThresholdCount: 2,
    })
    expect(stats.sessions.map((session) => [session.id, session.presentCount, session.totalCount, session.elapsed])).toEqual([
      [ids.past, 2, 3, true],
      [ids.now, 1, 3, true],
      [ids.later, 0, 3, false],
      [ids.next, 0, 3, false],
    ])
    expect(stats.sessions[0]?.rate).toBeCloseTo(2 / 3)
    const byId = new Map(stats.members.map((member) => [member.registrationId, member]))
    expect(byId.get(a.id)).toMatchObject({ presentCount: 2, elapsedCount: 2, rate: 1, bySession: { [ids.past]: true, [ids.now]: true } })
    expect(byId.get(b.id)).toMatchObject({ presentCount: 1, rate: 0.5, bySession: { [ids.past]: true, [ids.now]: false } })
    expect(byId.get(c.id)).toMatchObject({ presentCount: 0, rate: 0 })
    expect(stats.members).toHaveLength(3)
    expect(stats.absentBySession[ids.past]?.map((member) => member.registrationId)).toEqual([c.id])
    expect(stats.absentBySession[ids.now]?.map((member) => member.registrationId).sort()).toEqual([b.id, c.id].sort())
    expect(stats.absentBySession[ids.later]).toBeUndefined()
  })

  it('scopes giáo đoàn admins to their part and lets hệ phái filter by org unit', async () => {
    const { a, b, c } = await seedStatsScenario()

    const own = await callData<AttendanceStats>('attendance/stats', { retreatId: HP }, gdAdmin)
    expect(own.members.map((member) => member.registrationId).sort()).toEqual([a.id, c.id].sort())
    expect(own).toMatchObject({ officialCount: 2, averageRate: 0.5, belowThresholdCount: 1 })
    expect(own.sessions[0]).toMatchObject({ presentCount: 1, totalCount: 2 })

    const filtered = await callData<AttendanceStats>('attendance/stats', { retreatId: HP, orgUnitId: 'gd-ii' }, hePhaiAdmin)
    expect(filtered.members.map((member) => member.registrationId)).toEqual([b.id])

    const other = await callData<AttendanceStats>('attendance/stats', { retreatId: HP }, gdIiAdmin)
    expect(other.members.map((member) => member.registrationId)).toEqual([b.id])
    await expectDomainError(callData('attendance/stats', { retreatId: HP, orgUnitId: 'gd-ii' }, gdAdmin), 'FORBIDDEN')
  })

  it('refuses kiem_soat, plain staff and anon; reports null rates without sessions', async () => {
    await seedRetreats(finalizedHePhai(), finalizedGiaoDoan())
    await seedStaff(HP, 'ks-staff@test.local', 'staff-1@test.local')
    await official(HP, 'gd-i')
    for (const caller of [kiemSoat, kiemSoatStaff, staff, anon]) {
      await expectDomainError(callData('attendance/stats', { retreatId: HP }, caller), 'FORBIDDEN')
    }
    await expectDomainError(callData('attendance/stats', { retreatId: GD }, gdIiAdmin), 'FORBIDDEN')
    await expectDomainError(callData('attendance/stats', { retreatId: 'missing' }, hePhaiAdmin), 'NOT_FOUND')

    const empty = await callData<AttendanceStats>('attendance/stats', { retreatId: HP }, hePhaiAdmin)
    expect(empty).toMatchObject({
      officialCount: 1,
      elapsedSessionCount: 0,
      totalSessionCount: 0,
      averageRate: null,
      belowThresholdCount: 0,
      sessions: [],
    })
    expect(empty.members[0]).toMatchObject({ rate: null, bySession: {} })
  })

  it('keeps counting attendees after the retreat finished', async () => {
    await seedRetreats(finalizedHePhai({ status: 'finished', finishedAt: NOW }))
    const ids = await seedSessions(HP)
    const a = await official(HP, 'gd-i', {}, { participation: 'completed' })
    await seedPresent(HP, ids.past, a.id)
    const stats = await callData<AttendanceStats>('attendance/stats', { retreatId: HP }, hePhaiAdmin)
    expect(stats.officialCount).toBe(1)
    expect(stats.sessions[0]).toMatchObject({ presentCount: 1, totalCount: 1 })
  })
})

describe('attendance queries use indexes', () => {
  it('has no bare table scan in any route', async () => {
    await seedRetreats(finalizedHePhai())
    const ids = await seedSessions(HP)
    await seedStaff(HP, 'staff-1@test.local')
    const a = await official(HP, 'gd-i')
    await official(HP, 'gd-ii')
    await seedPresent(HP, ids.past, a.id)

    const plans = [
      await queryPlansOf('attendance/my-assignments', {}, staff),
      await queryPlansOf('attendance/scan', { retreatId: HP, sessionId: ids.now, qrToken: a.qrToken! }, staff),
      await queryPlansOf('attendance/scan', { retreatId: HP, sessionId: ids.now, qrToken: 'nope' }, staff),
      await queryPlansOf('attendance/mark', { retreatId: HP, sessionId: ids.now, registrationId: a.id }, staff),
      await queryPlansOf('attendance/search', { retreatId: HP, sessionId: ids.now, q: 'Phap' }, staff),
      await queryPlansOf('attendance/stats', { retreatId: HP }, hePhaiAdmin),
      await queryPlansOf('attendance/stats', { retreatId: HP, orgUnitId: 'gd-i' }, hePhaiAdmin),
      await queryPlansOf('attendance/set', { retreatId: HP, sessionId: ids.past, registrationId: a.id, present: false }, hePhaiAdmin),
    ].flat()

    expect(fullTableScans(plans)).toEqual([])
    const lines = plans.flat().join('\n')
    expect(lines).toContain('retreat_attendance_session')
    expect(lines).toContain('retreat_registrations_qr')
    expect(lines).toContain('retreat_staff_email')
  })
})
