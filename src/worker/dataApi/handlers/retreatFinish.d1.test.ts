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
import type { FinishPreviewResult, FinishSummary } from '#/domain/retreatFinish'
import type { MemberRetreatHistory } from '#/domain/memberRetreatHistory'
import type { Retreat } from '#/domain/retreat'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type { RetreatReportMeta, RetreatReportSummary } from '#/domain/retreatReport'
import type { RetreatSession } from '#/domain/retreatSession'
import type { Member } from '#/domain/types'
import { DEFAULT_RETREAT_CERTIFICATE } from '#/domain/retreat'
import { memberToRow } from '../rows/member'
import { registrationToRow } from '../rows/registration'
import { retreatToRow } from '../rows/retreat'
import { retreatSessionToRow } from '../rows/retreatSession'
import { clearData, insertStatement } from '../test/db'
import { NOW, callData, expectDomainError, fullTableScans, queryPlansOf } from '../test/callData'

const HP = 'r-hp-fin'
const GD = 'r-gd-fin'
const gdIiAdmin = signedIn('gd-ii-admin', { role: 'giao_doan_admin', orgUnitId: 'gd-ii' })

const finalizedHePhai = (overrides: Partial<Retreat> = {}) =>
  hePhaiRetreatDraft({
    id: HP,
    code: 'hpf',
    status: 'finalized',
    name: 'Khoa HP finish',
    finalizedAt: NOW,
    certificate: { ...DEFAULT_RETREAT_CERTIFICATE, enabled: true, minRatePct: 80, signerName: 'HT A' },
    ...overrides,
  })

const finalizedGiaoDoan = (overrides: Partial<Retreat> = {}) =>
  retreatDraft({
    id: GD,
    code: 'gdf',
    status: 'finalized',
    name: 'Khoa GD finish',
    finalizedAt: NOW,
    certificate: { ...DEFAULT_RETREAT_CERTIFICATE, enabled: true, minRatePct: 50 },
    ...overrides,
  })

async function seed(table: string, rows: Record<string, never>[]): Promise<void> {
  if (rows.length === 0) return
  await env.DB.batch(rows.map((row) => insertStatement(table, row)))
}
const seedRetreats = (...retreats: Retreat[]) => seed('retreats', retreats.map(retreatToRow) as never)

const sessionIds = (retreatId: string) => ({
  past: `${retreatId}-past`,
  now: `${retreatId}-now`,
  next: `${retreatId}-next`,
})

async function seedSessions(retreatId: string): Promise<ReturnType<typeof sessionIds>> {
  const ids = sessionIds(retreatId)
  const session = (id: string, date: string, buoi: RetreatSession['buoi'], startTime: string, endTime: string) =>
    retreatSessionToRow({ id, retreatId, date, buoi, startTime, endTime, noiDung: '' })
  await seed('retreat_sessions', [
    session(ids.past, '2026-07-24', 'sang', '08:00', '11:00'),
    session(ids.now, '2026-07-25', 'sang', '08:00', '11:00'),
    session(ids.next, '2026-07-26', 'sang', '08:00', '11:00'),
  ] as never)
  return ids
}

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
    cccd: String(600000000000 + seq),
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
    qrToken: `${seq.toString(16).padStart(8, '0')}${'c'.repeat(56)}`,
    approvedBy: 'hp-admin',
    approvedAt: NOW,
    ...registration,
  })
  await seed('members', [memberToRow(person)] as never)
  await seed('retreat_registrations', [registrationToRow(row)] as never)
  return row
}

async function seedPresent(
  retreatId: string,
  sessionId: string,
  registrationId: string,
): Promise<void> {
  await seed('retreat_attendance', [
    {
      id: newRecordIdLike(),
      retreat_id: retreatId,
      session_id: sessionId,
      registration_id: registrationId,
      present: 1,
      method: 'manual',
      recorded_by: 'hp-admin',
      recorded_at: NOW,
      version: 1,
    },
  ] as never)
}

function newRecordIdLike(): string {
  seq += 1
  return `att${seq.toString(16).padStart(17, '0')}`
}

beforeEach(async () => {
  seq = 0
  await clearData()
})

describe('retreats/finish-preview', () => {
  it('returns counts with future sessions dropped (R43, R44)', async () => {
    await seedRetreats(finalizedHePhai())
    const ids = await seedSessions(HP)
    const a = await official(HP, 'gd-i')
    const b = await official(HP, 'gd-ii')
    await seedPresent(HP, ids.past, a.id)
    await seedPresent(HP, ids.now, a.id)
    await seedPresent(HP, ids.past, b.id)

    const result = await callData<FinishPreviewResult>(
      'retreats/finish-preview',
      { retreatId: HP },
      hePhaiAdmin,
    )
    expect(result.preview).toMatchObject({
      futureSessionCount: 1,
      elapsedSessionCount: 2,
      historyCount: 2,
      passedCount: 1,
      notPassedCount: 1,
      certificateCount: 1,
    })
  })

  it('refuses non-organizers and non-finalized retreats', async () => {
    await seedRetreats(finalizedHePhai(), finalizedGiaoDoan({ status: 'closed', finalizedAt: null }))
    await expectDomainError(
      callData('retreats/finish-preview', { retreatId: HP }, gdAdmin),
      'FORBIDDEN',
    )
    await expectDomainError(
      callData('retreats/finish-preview', { retreatId: GD }, gdAdmin),
      'INVALID_STATUS',
    )
    await expectDomainError(
      callData('retreats/finish-preview', { retreatId: HP }, anon),
      'FORBIDDEN',
    )
  })
})

describe('retreats/finish', () => {
  it('writes rates, history, certificates and freezes the retreat (AC37)', async () => {
    await seedRetreats(finalizedHePhai())
    const ids = await seedSessions(HP)
    const a = await official(HP, 'gd-i')
    const b = await official(HP, 'gd-ii')
    const withdrawn = await official(HP, 'gd-i', {}, { participation: 'withdrawn', withdrawReason: 'x' })
    await seedPresent(HP, ids.past, a.id)
    await seedPresent(HP, ids.now, a.id)
    await seedPresent(HP, ids.past, b.id)

    const { retreat } = await callData<{ retreat: Retreat }>('retreats/finish', { retreatId: HP }, hePhaiAdmin)
    expect(retreat.status).toBe('finished')
    expect(retreat.finishedAt).toBe(NOW)

    const parts = await env.DB.prepare(
      `SELECT id, participation FROM retreat_registrations WHERE retreat_id = ? ORDER BY id`,
    )
      .bind(HP)
      .all<{ id: string; participation: string }>()
    const byId = new Map(parts.results.map((row) => [row.id, row.participation]))
    expect(byId.get(a.id)).toBe('completed')
    expect(byId.get(b.id)).toBe('not_passed')
    expect(byId.get(withdrawn.id)).toBe('withdrawn')

    const history = await env.DB.prepare(
      `SELECT member_id, rate, certificate_number FROM member_retreat_history WHERE retreat_id = ? ORDER BY member_id`,
    )
      .bind(HP)
      .all<{ member_id: string; rate: number | null; certificate_number: string | null }>()
    expect(history.results).toHaveLength(2)
    const histA = history.results.find((row) => row.member_id === a.memberId)!
    expect(histA.rate).toBe(1)
    expect(histA.certificate_number).toMatch(/^KT-2026-hpf-0001$/)

    const certs = await env.DB.prepare(`SELECT number, registration_id, data FROM retreat_certificates WHERE retreat_id = ?`)
      .bind(HP)
      .all<{ number: string; registration_id: string; data: string }>()
    expect(certs.results).toHaveLength(1)
    expect(certs.results[0]?.registration_id).toBe(a.id)
    expect(JSON.parse(certs.results[0]!.data)).not.toHaveProperty('cccd')

    const actions = await env.DB.prepare(
      `SELECT action FROM retreat_actions WHERE retreat_id = ? AND action = 'finish'`,
    )
      .bind(HP)
      .all()
    expect(actions.results).toHaveLength(1)

    await expectDomainError(
      callData('retreats/finish', { retreatId: HP }, hePhaiAdmin),
      'INVALID_STATUS',
    )
  })

  it('with no sessions: history for every official, rate null, no certificates (R45)', async () => {
    await seedRetreats(finalizedGiaoDoan({ certificate: { ...DEFAULT_RETREAT_CERTIFICATE, enabled: false } }))
    const a = await official(GD, 'gd-i')
    await official(GD, 'gd-i', {}, { participation: 'withdrawn', withdrawReason: 'x' })

    await callData('retreats/finish', { retreatId: GD }, gdAdmin)
    const history = await env.DB.prepare(
      `SELECT member_id, rate, certificate_number FROM member_retreat_history WHERE retreat_id = ?`,
    )
      .bind(GD)
      .all<{ member_id: string; rate: number | null; certificate_number: string | null }>()
    expect(history.results).toEqual([
      { member_id: a.memberId, rate: null, certificate_number: null },
    ])
    const certCount = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM retreat_certificates WHERE retreat_id = ?`,
    )
      .bind(GD)
      .first<{ n: number }>()
    expect(certCount?.n).toBe(0)
  })

  it('refuses giáo đoàn admin on a hệ phái retreat and kiểm soát', async () => {
    await seedRetreats(finalizedHePhai())
    await expectDomainError(callData('retreats/finish', { retreatId: HP }, gdAdmin), 'FORBIDDEN')
    await expectDomainError(callData('retreats/finish', { retreatId: HP }, kiemSoat), 'FORBIDDEN')
  })
})

describe('retreats/finish-summary and retreat-report/rows', () => {
  it('returns matching numbers after finish (AC40)', async () => {
    await seedRetreats(finalizedHePhai())
    const ids = await seedSessions(HP)
    const a = await official(HP, 'gd-i')
    await seedPresent(HP, ids.past, a.id)
    await seedPresent(HP, ids.now, a.id)
    await callData('retreats/finish', { retreatId: HP }, hePhaiAdmin)

    const summary = await callData<FinishSummary>(
      'retreats/finish-summary',
      { retreatId: HP },
      hePhaiAdmin,
    )
    expect(summary.officialCount).toBe(1)
    expect(summary.passedCount).toBe(1)
    expect(summary.certificateCount).toBe(1)
    expect(summary.presentCount).toBe(1)
    expect(summary.orgs.some((row) => row.orgUnitId === 'gd-i' && row.passedCount === 1)).toBe(true)
    expect(summary.sessions).toHaveLength(3)
    expect(summary.members[0]?.certificateNumber).toMatch(/^KT-/)

    const report = await callData<{ meta: RetreatReportMeta; summary: RetreatReportSummary }>(
      'retreat-report/rows',
      { retreatId: HP },
      hePhaiAdmin,
    )
    expect(report.summary.passedCount).toBe(summary.passedCount)
    expect(report.summary.certificateCount).toBe(summary.certificateCount)
    expect(report.summary.averageRate).toBe(summary.averageRate)
    expect(report.meta.name).toBe('Khoa HP finish')
  })

  it('scopes giáo đoàn admins to their org part', async () => {
    await seedRetreats(finalizedHePhai({ status: 'finished', finishedAt: NOW }))
    await official(HP, 'gd-i')
    await official(HP, 'gd-ii')
    const summary = await callData<FinishSummary>(
      'retreats/finish-summary',
      { retreatId: HP },
      gdAdmin,
    )
    expect(summary.officialCount).toBe(1)
    expect(summary.orgs.every((row) => row.orgUnitId === 'gd-i')).toBe(true)

    const other = await callData<FinishSummary>(
      'retreats/finish-summary',
      { retreatId: HP },
      gdIiAdmin,
    )
    expect(other.officialCount).toBe(1)
    expect(other.orgs.every((row) => row.orgUnitId === 'gd-ii')).toBe(true)
  })

  it('uses an index for member history list (no bare SCAN)', async () => {
    await seedRetreats(finalizedHePhai({ status: 'finished', finishedAt: NOW }))
    const a = await official(HP, 'gd-i')
    await seed('member_retreat_history', [
      {
        id: 'hist1',
        member_id: a.memberId,
        retreat_id: HP,
        type: 'he_phai',
        loai: 'khac',
        name: 'Khoa',
        start_date: '2026-07-01',
        end_date: '2026-07-05',
        rate: 1,
        certificate_number: 'KT-2026-hpf-0001',
        created_at: NOW,
      },
    ] as never)

    const plans = await queryPlansOf(
      'retreat-history/list-by-member',
      { memberId: a.memberId },
      hePhaiAdmin,
    )
    expect(fullTableScans(plans)).toEqual([])
  })
})

describe('retreat-history/list-by-member', () => {
  it('lists history for a member the caller can manage (AC39)', async () => {
    await seedRetreats(finalizedHePhai({ status: 'finished', finishedAt: NOW }))
    const a = await official(HP, 'gd-i')
    await seed('member_retreat_history', [
      {
        id: 'hist1',
        member_id: a.memberId,
        retreat_id: HP,
        type: 'he_phai',
        loai: 'khac',
        name: 'Khoa HP finish',
        start_date: '2026-07-01',
        end_date: '2026-07-05',
        rate: 1,
        certificate_number: 'KT-2026-hpf-0001',
        created_at: NOW,
      },
    ] as never)

    const result = await callData<{ items: MemberRetreatHistory[] }>(
      'retreat-history/list-by-member',
      { memberId: a.memberId },
      gdAdmin,
    )
    expect(result.items).toHaveLength(1)
    expect(result.items[0]).toMatchObject({
      memberId: a.memberId,
      name: 'Khoa HP finish',
      certificateNumber: 'KT-2026-hpf-0001',
      rate: 1,
    })

    await expectDomainError(
      callData('retreat-history/list-by-member', { memberId: a.memberId }, gdIiAdmin),
      'FORBIDDEN',
    )
    await expectDomainError(
      callData('retreat-history/list-by-member', { memberId: a.memberId }, anon),
      'FORBIDDEN',
    )
  })
})

describe('finish-summary rate clock', () => {
  it('keeps rates frozen after finish when a future session later elapses (AC40)', async () => {
    await seedRetreats(finalizedHePhai())
    const ids = await seedSessions(HP)
    const a = await official(HP, 'gd-i')
    await seedPresent(HP, ids.past, a.id)
    await seedPresent(HP, ids.now, a.id)
    // At NOW (2026-07-25 10:00 GMT+7): 2 elapsed of 3 → rate 1.0; future session next day.
    await callData('retreats/finish', { retreatId: HP }, hePhaiAdmin)

    const afterFinish = await callData<FinishSummary>(
      'retreats/finish-summary',
      { retreatId: HP },
      hePhaiAdmin,
    )
    expect(afterFinish.members[0]?.rate).toBe(1)
    expect(afterFinish.members[0]?.elapsedSessionCount).toBe(2)
    expect(afterFinish.averageRate).toBe(1)

    // Two days later the "next" session has elapsed; rates must not change.
    const later = await callData<FinishSummary>(
      'retreats/finish-summary',
      { retreatId: HP },
      hePhaiAdmin,
      '2026-07-27T03:00:00.000Z',
    )
    expect(later.members[0]?.rate).toBe(1)
    expect(later.members[0]?.elapsedSessionCount).toBe(2)
    expect(later.averageRate).toBe(1)
    expect(later.certificateCount).toBe(afterFinish.certificateCount)
  })
})

describe('R49 finished writes still refused by earlier phases', () => {
  it('attendance set refuses a finished retreat', async () => {
    await seedRetreats(finalizedHePhai({ status: 'finished', finishedAt: NOW }))
    const ids = await seedSessions(HP)
    const a = await official(HP, 'gd-i')
    await expectDomainError(
      callData(
        'attendance/set',
        { retreatId: HP, sessionId: ids.past, registrationId: a.id, present: true },
        hePhaiAdmin,
      ),
      'INVALID_STATUS',
    )
  })
})
