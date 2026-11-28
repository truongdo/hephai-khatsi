import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  MEMBER_ID,
  RETREAT_ID,
  anon,
  gdAdmin,
  hePhaiAdmin,
  hePhaiRetreatDraft,
  kiemSoat,
  memberDraft,
  registrationDraft,
  retreatDraft,
  secretary,
  signedIn,
} from '#/domain/authz/testFixtures'
import { giaoPhamHePhaiRankOrder } from '#/domain/giaoPhamHePhaiRankOrder'
import type { Member } from '#/domain/types'
import type { Retreat, RetreatDoiTuong } from '#/domain/retreat'
import { retreatEligibilityWarnings } from '#/domain/retreatEligibility'
import type { OrgListStatus } from '#/domain/retreatOrgList'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import { memberToRow } from '../rows/member'
import { registrationToRow } from '../rows/registration'
import { retreatToRow } from '../rows/retreat'
import { clearData, insertStatement } from '../test/db'
import { NOW, callData, expectDomainError, fullTableScans, queryPlansOf } from '../test/callData'
import type {
  RegistrationListItem,
  RegistrationListResult,
  RegistrationMemberHit,
} from './registrations'

/** Inside the retreat's registration window (dangKyMoTu..dangKyDongLuc). */
const IN_WINDOW = '2026-07-10T00:00:00.000Z'
const HP_RETREAT_ID = 'r-hp-open'
const gdIiAdmin = signedIn('gd-ii-admin', { role: 'giao_doan_admin', orgUnitId: 'gd-ii' })

const openRetreat = (overrides: Partial<Retreat> = {}) =>
  retreatDraft({ id: RETREAT_ID, code: 'gd-code', status: 'open', ...overrides })
const openHePhaiRetreat = (overrides: Partial<Retreat> = {}) =>
  hePhaiRetreatDraft({ id: HP_RETREAT_ID, code: 'hp-code', status: 'open', ...overrides })

async function seed(table: string, rows: Record<string, never>[]): Promise<void> {
  await env.DB.batch(rows.map((row) => insertStatement(table, row)))
}
const seedRetreats = (...retreats: Retreat[]) => seed('retreats', retreats.map(retreatToRow) as never)
const seedMembers = (...members: Member[]) => seed('members', members.map(memberToRow) as never)
const seedRegistrations = (...registrations: RetreatRegistration[]) =>
  seed('retreat_registrations', registrations.map(registrationToRow) as never)

async function seedOrgList(retreatId: string, orgUnitId: string, status: OrgListStatus): Promise<void> {
  await seed('retreat_org_lists', [{ retreat_id: retreatId, org_unit_id: orgUnitId, status }] as never)
}

async function versionOf(id: string): Promise<number | null> {
  return env.DB.prepare('SELECT version FROM retreat_registrations WHERE id = ?').bind(id).first<number>('version')
}

const pending = (overrides: Partial<RetreatRegistration> = {}) => registrationDraft(overrides)

let seq = 0

/** A member with a unique CCCD; `rank` sets the giáo phẩm hệ phái and its sort column. */
function person(overrides: Partial<Member> & { rank?: string } = {}): Member {
  seq += 1
  const { rank, ...rest } = overrides
  return memberDraft({
    cccd: String(100000000000 + seq),
    ...(rank
      ? {
          giaoPhamHePhai: { rank },
          giaoPhamHePhaiRankOrder: giaoPhamHePhaiRankOrder(rank, rest.sanghaType ?? 'tang'),
        }
      : {}),
    ...rest,
  })
}

function registrationOf(
  member: Member,
  retreatId: string,
  overrides: Partial<RetreatRegistration> = {},
): RetreatRegistration {
  return registrationDraft({ retreatId, memberId: member.id, orgUnitId: member.orgUnitId, ...overrides })
}

/** Seeds the members and a pending registration for each. */
async function seedPeople(retreatId: string, ...members: Member[]): Promise<RetreatRegistration[]> {
  const registrations = members.map((member) => registrationOf(member, retreatId))
  await seedMembers(...members)
  await seedRegistrations(...registrations)
  return registrations
}

const names = (result: { items: RegistrationListItem[] }) => result.items.map((item) => item.member.phapDanh)

beforeEach(async () => {
  await clearData()
})

describe('registrations/create (proxy only)', () => {
  const proxy = { retreatId: RETREAT_ID, memberId: MEMBER_ID, registeredVia: 'proxy', extraAnswers: {} }
  const registrationId = `${RETREAT_ID}_${MEMBER_ID}`

  beforeEach(async () => {
    await seedRetreats(openRetreat())
    await seedMembers(memberDraft())
  })

  it('lets a giáo đoàn admin register a member of their org, recording the caller', async () => {
    const registration = await callData<RetreatRegistration>(
      'registrations/create',
      { ...proxy, registeredBy: 'someone-else' },
      gdAdmin,
      IN_WINDOW,
    )
    expect(registration).toEqual({
      id: registrationId,
      retreatId: RETREAT_ID,
      memberId: MEMBER_ID,
      orgUnitId: 'gd-i',
      registeredVia: 'proxy',
      registeredBy: 'gd-admin',
      extraAnswers: {},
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
      createdAt: IN_WINDOW,
      updatedAt: IN_WINDOW,
    })
    expect(await callData('registrations/get', { id: registrationId })).toEqual(registration)
    expect(await versionOf(registrationId)).toBe(1)
  })

  it('does not edit the member profile (R11)', async () => {
    const before = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(MEMBER_ID).first()
    await callData('registrations/create', proxy, gdAdmin, IN_WINDOW)
    expect(await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(MEMBER_ID).first()).toEqual(before)
  })

  it('lets hệ phái admin and secretary register by proxy', async () => {
    expect(
      (await callData<RetreatRegistration>('registrations/create', proxy, secretary, IN_WINDOW)).registeredBy,
    ).toBe('hp-sec')
    await clearData()
    await seedRetreats(openRetreat())
    await seedMembers(memberDraft())
    expect(
      (await callData<RetreatRegistration>('registrations/create', proxy, hePhaiAdmin, IN_WINDOW)).registeredBy,
    ).toBe('hp-admin')
  })

  it('refuses a self registration here (it is my-retreats/register)', async () => {
    await expectDomainError(
      callData('registrations/create', { ...proxy, registeredVia: 'self' }, gdAdmin, IN_WINDOW),
      'INVALID_INPUT',
    )
    expect(await versionOf(registrationId)).toBeNull()
  })

  it('treats a missing registeredVia as proxy', async () => {
    const registration = await callData<RetreatRegistration>(
      'registrations/create',
      { ...proxy, registeredVia: undefined },
      gdAdmin,
      IN_WINDOW,
    )
    expect(registration.registeredVia).toBe('proxy')
  })

  it('refuses anon, kiểm soát and a giáo đoàn admin of another org unit', async () => {
    await expectDomainError(callData('registrations/create', proxy, anon, IN_WINDOW), 'UNAUTHORIZED')
    await expectDomainError(callData('registrations/create', proxy, kiemSoat, IN_WINDOW), 'FORBIDDEN')
    await expectDomainError(callData('registrations/create', proxy, gdIiAdmin, IN_WINDOW), 'FORBIDDEN')
  })

  it('lets a giáo đoàn admin register only their org’s members on a hệ phái retreat (R11)', async () => {
    await seedRetreats(openHePhaiRetreat())
    const other = person({ orgUnitId: 'gd-ii' })
    await seedMembers(other)
    const body = { retreatId: HP_RETREAT_ID, extraAnswers: {} }
    await expectDomainError(
      callData('registrations/create', { ...body, memberId: other.id }, gdAdmin, IN_WINDOW),
      'FORBIDDEN',
    )
    expect(await callData('registrations/create', { ...body, memberId: MEMBER_ID }, gdAdmin, IN_WINDOW)).toMatchObject({
      orgUnitId: 'gd-i',
    })
    expect(await callData('registrations/create', { ...body, memberId: other.id }, hePhaiAdmin, IN_WINDOW)).toMatchObject({
      orgUnitId: 'gd-ii',
      registeredBy: 'hp-admin',
    })
  })

  it('refuses a member of an org unit outside a hệ phái retreat’s participants', async () => {
    await seedRetreats(openHePhaiRetreat({ participatingOrgUnitIds: ['gd-ii'] }))
    await expectDomainError(
      callData('registrations/create', { ...proxy, retreatId: HP_RETREAT_ID }, hePhaiAdmin, IN_WINDOW),
      'FORBIDDEN',
    )
  })

  it.each(['draft', 'closed'] as const)('refuses a %s retreat with INVALID_STATUS', async (status) => {
    await clearData()
    await seedRetreats(openRetreat({ status }))
    await seedMembers(memberDraft())
    await expectDomainError(callData('registrations/create', proxy, gdAdmin, IN_WINDOW), 'INVALID_STATUS')
  })

  it.each([
    ['before', '2026-06-30T23:59:59.000Z'],
    ['after', '2026-07-20T00:00:01.000Z'],
    ['after (the default now)', NOW],
  ])('refuses a registration %s the window with INVALID_INPUT', async (_, now) => {
    await expectDomainError(callData('registrations/create', proxy, gdAdmin, now), 'INVALID_INPUT')
  })

  it('refuses a retreat that allows self registration only', async () => {
    await clearData()
    await seedRetreats(openRetreat({ quyenDangKy: 'tu_dang_ky' }))
    await seedMembers(memberDraft())
    await expectDomainError(callData('registrations/create', proxy, gdAdmin, IN_WINDOW), 'INVALID_INPUT')
  })

  it.each(['da_gui', 'da_nhan'] as const)('refuses once the org list is %s (AC15)', async (status) => {
    await seedOrgList(RETREAT_ID, 'gd-i', status)
    await expectDomainError(callData('registrations/create', proxy, gdAdmin, IN_WINDOW), 'INVALID_STATUS')
    expect(await versionOf(registrationId)).toBeNull()
  })

  it.each(['chua_gui', 'da_tra_lai'] as const)('registers while the org list is %s', async (status) => {
    await seedOrgList(RETREAT_ID, 'gd-i', status)
    await callData('registrations/create', proxy, gdAdmin, IN_WINDOW)
    expect(await versionOf(registrationId)).toBe(1)
  })

  it('does not block a member the retreat’s audience would warn about (AC16)', async () => {
    await clearData()
    await seedRetreats(
      openRetreat({ doiTuong: { gioiBo: 'ni', minGiaoPham: 'thuong_toa', minHaLap: 50, ghiChu: '' } }),
    )
    await seedMembers(memberDraft())
    await callData('registrations/create', proxy, gdAdmin, IN_WINDOW)
    expect(await versionOf(registrationId)).toBe(1)
  })

  it('refuses a duplicate registration', async () => {
    await callData('registrations/create', proxy, gdAdmin, IN_WINDOW)
    await expectDomainError(callData('registrations/create', proxy, gdAdmin, IN_WINDOW), 'ALREADY_EXISTS')
  })

  it('registers again in place after a cancellation, keeping the first createdAt', async () => {
    await seedRegistrations(
      pending({
        status: 'cancelled',
        cancelledBy: 'gd-admin',
        cancelledAt: '2026-07-02T00:00:00.000Z',
        approvedBy: 'old',
        approvedAt: '2026-07-01T12:00:00.000Z',
        createdAt: '2026-07-01T00:00:00.000Z',
      }),
    )
    const registration = await callData<RetreatRegistration>('registrations/create', proxy, gdAdmin, IN_WINDOW)
    expect(registration).toMatchObject({
      status: 'pending',
      registeredVia: 'proxy',
      registeredBy: 'gd-admin',
      approvedBy: null,
      approvedAt: null,
      cancelledBy: null,
      cancelledAt: null,
      createdAt: '2026-07-01T00:00:00.000Z',
      updatedAt: IN_WINDOW,
    })
    expect(await callData('registrations/get', { id: registrationId })).toEqual(registration)
    expect(await versionOf(registrationId)).toBe(2)
  })

  it('is NOT_FOUND for a missing retreat or member', async () => {
    await expectDomainError(
      callData('registrations/create', { ...proxy, retreatId: 'nope' }, gdAdmin, IN_WINDOW),
      'NOT_FOUND',
    )
    await expectDomainError(
      callData('registrations/create', { ...proxy, memberId: 'gd-i_tang_999999999999' }, gdAdmin, IN_WINDOW),
      'NOT_FOUND',
    )
  })

  it('requires the retreat’s extra answers and checks their types', async () => {
    await clearData()
    await seedRetreats(
      openRetreat({
        extraFields: [
          { key: 'size_ao', label: 'Cỡ áo', kind: 'short_text', required: true },
          { key: 'tuoi', label: 'Tuổi', kind: 'number', required: false },
        ],
      }),
    )
    await seedMembers(memberDraft())
    await expectDomainError(callData('registrations/create', proxy, gdAdmin, IN_WINDOW), 'INVALID_INPUT')
    await expectDomainError(
      callData('registrations/create', { ...proxy, extraAnswers: { size_ao: '  ' } }, gdAdmin, IN_WINDOW),
      'INVALID_INPUT',
    )
    await expectDomainError(
      callData('registrations/create', { ...proxy, extraAnswers: { size_ao: 'M', tuoi: 'abc' } }, gdAdmin, IN_WINDOW),
      'INVALID_INPUT',
    )
    const registration = await callData<RetreatRegistration>(
      'registrations/create',
      { ...proxy, extraAnswers: { size_ao: 'M', tuoi: 30 } },
      gdAdmin,
      IN_WINDOW,
    )
    expect(registration.extraAnswers).toEqual({ size_ao: 'M', tuoi: 30 })
  })

  it.each([
    ['a missing retreatId', { ...proxy, retreatId: undefined }],
    ['a missing memberId', { ...proxy, memberId: undefined }],
    ['an unknown registeredVia', { ...proxy, registeredVia: 'other' }],
    ['extraAnswers that is not an object', { ...proxy, extraAnswers: 'x' }],
    ['a non-scalar answer', { ...proxy, extraAnswers: { a: ['x'] } }],
  ])('rejects %s', async (_, body) => {
    await expectDomainError(callData('registrations/create', body, gdAdmin, IN_WINDOW), 'INVALID_INPUT')
  })
})

describe('registrations/get', () => {
  it('is public and returns null when missing', async () => {
    await seedRegistrations(pending())
    expect(await callData<RetreatRegistration>('registrations/get', { id: pending().id }, anon)).toEqual(pending())
    expect(await callData('registrations/get', { id: 'nope' }, anon)).toBeNull()
  })

  it('rejects a missing id', async () => {
    await expectDomainError(callData('registrations/get', {}), 'INVALID_INPUT')
  })
})

describe('registrations/review', () => {
  const other = memberDraft({ cccd: '012345678902' })
  const second = () => pending({ memberId: other.id })
  const approved = (overrides: Partial<RetreatRegistration> = {}) =>
    pending({ status: 'approved', approvedBy: 'x', approvedAt: '2026-07-01T00:00:00.000Z', ...overrides })
  const review = (body: Record<string, unknown>, caller = gdAdmin) =>
    callData<RetreatRegistration[]>('registrations/review', body, caller)

  beforeEach(async () => {
    await seedRetreats(openRetreat())
  })

  it('approves a pending registration as the caller, with no rejection reason', async () => {
    await seedRegistrations(pending())
    const [reviewed] = await review({ ids: [pending().id], status: 'approved', rejectionReason: 'ignored' })
    expect(reviewed).toMatchObject({
      status: 'approved',
      approvedBy: 'gd-admin',
      approvedAt: NOW,
      rejectionReason: null,
      updatedAt: NOW,
    })
    expect(await callData('registrations/get', { id: pending().id })).toEqual(reviewed)
    expect(await versionOf(pending().id)).toBe(2)
  })

  it('rejects with a trimmed reason', async () => {
    await seedRegistrations(pending())
    const [reviewed] = await review(
      { ids: [pending().id], status: 'rejected', rejectionReason: '  Không đúng đối tượng ' },
      hePhaiAdmin,
    )
    expect(reviewed).toMatchObject({ status: 'rejected', approvedBy: 'hp-admin', rejectionReason: 'Không đúng đối tượng' })
  })

  it.each([
    ['blank', '   '],
    ['empty', ''],
    ['null', null],
    ['absent', undefined],
  ])('stores no reason when the rejection reason is %s', async (_, rejectionReason) => {
    await seedRegistrations(pending())
    const [reviewed] = await review({ ids: [pending().id], status: 'rejected', rejectionReason })
    expect(reviewed).toMatchObject({ status: 'rejected', rejectionReason: null })
  })

  it('reviews several registrations at once, returned in the order asked', async () => {
    await seedRegistrations(pending(), second())
    const reviewed = await review({ ids: [second().id, pending().id], status: 'approved' }, secretary)
    expect(reviewed.map((registration) => registration.id)).toEqual([second().id, pending().id])
    expect(reviewed.map((registration) => registration.approvedBy)).toEqual(['hp-sec', 'hp-sec'])
  })

  it('switches an approved registration to rejected and back (R15)', async () => {
    await seedRegistrations(approved())
    const [rejected] = await review({ ids: [pending().id], status: 'rejected', rejectionReason: 'Thiếu hồ sơ' })
    expect(rejected).toMatchObject({ status: 'rejected', approvedBy: 'gd-admin', rejectionReason: 'Thiếu hồ sơ' })
    const [again] = await review({ ids: [pending().id], status: 'approved' })
    expect(again).toMatchObject({ status: 'approved', rejectionReason: null })
    expect(await versionOf(pending().id)).toBe(3)
  })

  it.each([
    ['approved', approved()],
    ['rejected', pending({ status: 'rejected', approvedBy: 'x', approvedAt: '2026-07-01T00:00:00.000Z', rejectionReason: 'r' })],
  ])('resets a %s registration to pending, clearing reviewer and reason', async (_, before) => {
    await seedRegistrations(before)
    const [reset] = await review({ ids: [pending().id], status: 'pending', rejectionReason: 'ignored' })
    expect(reset).toMatchObject({
      status: 'pending',
      approvedBy: null,
      approvedAt: null,
      rejectionReason: null,
      updatedAt: NOW,
    })
    expect(await callData('registrations/get', { id: pending().id })).toEqual(reset)
    expect(await env.DB.prepare('SELECT approved_by FROM retreat_registrations WHERE id = ?').bind(pending().id).first('approved_by')).toBeNull()
  })

  it.each(['da_gui', 'da_nhan'] as const)('refuses every review once the org list is %s (AC15)', async (status) => {
    await seedRegistrations(pending(), approved({ memberId: other.id }))
    await seedOrgList(RETREAT_ID, 'gd-i', status)
    for (const next of ['approved', 'rejected', 'pending'] as const) {
      await expectDomainError(review({ ids: [pending().id], status: next }), 'INVALID_STATUS')
    }
    expect(await versionOf(pending().id)).toBe(1)
  })

  it.each(['chua_gui', 'da_tra_lai'] as const)('reviews while the org list is %s', async (status) => {
    await seedRegistrations(pending())
    await seedOrgList(RETREAT_ID, 'gd-i', status)
    expect(await review({ ids: [pending().id], status: 'approved' })).toHaveLength(1)
  })

  it('reviews nothing when one org part of a hệ phái retreat is locked', async () => {
    await seedRetreats(openHePhaiRetreat())
    const inGdI = person({ orgUnitId: 'gd-i' })
    const inGdIi = person({ orgUnitId: 'gd-ii' })
    const [a, b] = await seedPeople(HP_RETREAT_ID, inGdI, inGdIi)
    await seedOrgList(HP_RETREAT_ID, 'gd-ii', 'da_gui')
    await expectDomainError(review({ ids: [a!.id, b!.id], status: 'approved' }, hePhaiAdmin), 'INVALID_STATUS')
    expect(await versionOf(a!.id)).toBe(1)
    expect(await review({ ids: [a!.id], status: 'approved' }, hePhaiAdmin)).toHaveLength(1)
  })

  it('refuses a cancelled registration', async () => {
    await seedRegistrations(pending({ status: 'cancelled', cancelledBy: 'x', cancelledAt: NOW }))
    await expectDomainError(review({ ids: [pending().id], status: 'approved' }), 'INVALID_STATUS')
  })

  it('reviews nothing when one of several is cancelled', async () => {
    await seedRegistrations(pending(), { ...second(), status: 'cancelled', cancelledBy: 'x', cancelledAt: NOW })
    await expectDomainError(review({ ids: [pending().id, second().id], status: 'approved' }), 'INVALID_STATUS')
    expect(await versionOf(pending().id)).toBe(1)
  })

  it('refuses a giáo đoàn admin of another org unit, anon and kiểm soát', async () => {
    await seedRegistrations(pending())
    for (const caller of [gdIiAdmin, anon, kiemSoat]) {
      await expectDomainError(review({ ids: [pending().id], status: 'approved' }, caller), 'FORBIDDEN')
    }
    expect(await versionOf(pending().id)).toBe(1)
  })

  it('lets a giáo đoàn admin review only their own org part of a hệ phái retreat', async () => {
    await seedRetreats(openHePhaiRetreat())
    const [own, foreign] = await seedPeople(HP_RETREAT_ID, person({ orgUnitId: 'gd-i' }), person({ orgUnitId: 'gd-ii' }))
    await expectDomainError(review({ ids: [foreign!.id], status: 'approved' }), 'FORBIDDEN')
    await expectDomainError(review({ ids: [own!.id, foreign!.id], status: 'approved' }), 'FORBIDDEN')
    expect(await review({ ids: [own!.id], status: 'approved' })).toHaveLength(1)
  })

  it('is NOT_FOUND when an id is missing', async () => {
    await seedRegistrations(pending())
    await expectDomainError(review({ ids: [pending().id, 'nope'], status: 'approved' }), 'NOT_FOUND')
    expect(await versionOf(pending().id)).toBe(1)
  })

  it.each([
    ['an unknown status', { ids: ['a'], status: 'cancelled' }],
    ['a missing status', { ids: ['a'] }],
    ['ids that are not a list', { ids: 'a', status: 'approved' }],
    ['a non-string reason', { ids: ['a'], status: 'rejected', rejectionReason: 5 }],
  ])('rejects %s', async (_, body) => {
    await expectDomainError(review(body), 'INVALID_INPUT')
  })
})

describe('registrations/cancel (staff, R14)', () => {
  type ActionRow = { action: string; actor: string; org_unit_id: string; at: string; data: string }
  const actions = (retreatId = RETREAT_ID) =>
    env.DB.prepare('SELECT action, actor, org_unit_id, at, data FROM retreat_actions WHERE retreat_id = ?')
      .bind(retreatId)
      .all<ActionRow>()
      .then(({ results }) => results)
  const cancel = (id: string, caller = gdAdmin) => callData<RetreatRegistration>('registrations/cancel', { id }, caller)

  beforeEach(async () => {
    await seedRetreats(openRetreat())
  })

  it('cancels a pending registration and records the action', async () => {
    await seedRegistrations(pending())
    const cancelled = await cancel(pending().id)
    expect(cancelled).toMatchObject({ status: 'cancelled', cancelledBy: 'gd-admin', cancelledAt: NOW, updatedAt: NOW })
    expect(await callData('registrations/get', { id: pending().id })).toEqual(cancelled)
    expect(await versionOf(pending().id)).toBe(2)
    expect(await actions()).toEqual([
      {
        action: 'cancel_registration',
        actor: 'gd-admin',
        org_unit_id: 'gd-i',
        at: NOW,
        data: JSON.stringify({ registrationId: pending().id }),
      },
    ])
  })

  it('cancels an approved registration too, as hệ phái scope', async () => {
    await seedRegistrations(pending({ status: 'approved', approvedBy: 'x', approvedAt: NOW }))
    expect(await cancel(pending().id, hePhaiAdmin)).toMatchObject({ status: 'cancelled', cancelledBy: 'hp-admin' })
  })

  it('takes the cancelled registration out of the list and its stats', async () => {
    await seedRegistrations(pending())
    await seedMembers(memberDraft())
    await cancel(pending().id)
    const result = await callData<RegistrationListResult>('registrations/list', { retreatId: RETREAT_ID }, gdAdmin)
    expect(result.items).toEqual([])
    expect(result.stats).toEqual({ total: 0, pending: 0, approved: 0, rejected: 0 })
  })

  it.each(['da_gui', 'da_nhan'] as const)('refuses once the org list is %s', async (status) => {
    await seedRegistrations(pending())
    await seedOrgList(RETREAT_ID, 'gd-i', status)
    await expectDomainError(cancel(pending().id), 'INVALID_STATUS')
    expect(await versionOf(pending().id)).toBe(1)
    expect(await actions()).toEqual([])
  })

  it('cancels while the list was returned (da_tra_lai)', async () => {
    await seedRegistrations(pending())
    await seedOrgList(RETREAT_ID, 'gd-i', 'da_tra_lai')
    expect((await cancel(pending().id)).status).toBe('cancelled')
  })

  it('refuses a registration that is already cancelled', async () => {
    await seedRegistrations(pending({ status: 'cancelled', cancelledBy: 'x', cancelledAt: NOW }))
    await expectDomainError(cancel(pending().id), 'INVALID_STATUS')
    expect(await actions()).toEqual([])
  })

  it('refuses anon, kiểm soát and a giáo đoàn admin of another org part', async () => {
    await seedRegistrations(pending())
    for (const caller of [anon, kiemSoat, gdIiAdmin]) {
      await expectDomainError(cancel(pending().id, caller), 'FORBIDDEN')
    }
    expect(await versionOf(pending().id)).toBe(1)
  })

  it('is NOT_FOUND for a missing registration and rejects a missing id', async () => {
    await expectDomainError(cancel('nope'), 'NOT_FOUND')
    await expectDomainError(callData('registrations/cancel', {}, gdAdmin), 'INVALID_INPUT')
  })
})

describe('registrations/list', () => {
  const list = (body: Record<string, unknown>, caller = hePhaiAdmin) =>
    callData<RegistrationListResult>('registrations/list', { retreatId: HP_RETREAT_ID, ...body }, caller)

  /** Spans three org units, ranks, years and hạ lạp keys: the R24 order is B, A, C, D, E, Y, X, Z, W. */
  async function seedR24Members(): Promise<void> {
    await seedPeople(
      HP_RETREAT_ID,
      person({ orgUnitId: 'gd-ii', rank: 'hoa_thuong', phapDanh: 'E' }),
      person({ rank: 'dai_duc', phapDanh: 'A', thoGioiTyKheoYear: 2000 }),
      person({ rank: 'dai_duc', phapDanh: 'B', thoGioiTyKheoYear: 1990 }),
      person({ rank: 'ty_kheo', phapDanh: 'C' }),
      person({ phapDanh: 'D' }),
      person({ orgUnitId: 'gd-iii', rank: 'ty_kheo', phapDanh: 'X', sapXepHaLap: 'a' }),
      person({ orgUnitId: 'gd-iii', rank: 'ty_kheo', phapDanh: 'Y', sapXepHaLap: 'b' }),
      person({ orgUnitId: 'gd-iii', rank: 'ty_kheo', phapDanh: 'a-second' }),
      person({ orgUnitId: 'gd-iii', rank: 'ty_kheo', phapDanh: 'A-first' }),
    )
  }
  const R24_ORDER = ['B', 'A', 'C', 'D', 'E', 'Y', 'X', 'A-first', 'a-second']

  beforeEach(async () => {
    await seedRetreats(openHePhaiRetreat())
  })

  it('returns the registration, a lean member, the org unit and warnings in one request', async () => {
    const member = person({
      phapDanh: 'Thiện Minh',
      theDanh: 'Nguyễn Văn A',
      dienThoai: '0912 345 678',
      rank: 'ty_kheo',
      haLap: 7,
      thoGioiTyKheoYear: 1999,
    })
    await seedMembers(member)
    await seedRegistrations(registrationOf(member, HP_RETREAT_ID, { qrToken: 'secret-token' }))
    const result = await list({})
    expect(result.nextCursor).toBeNull()
    expect(result.items).toEqual([
      {
        registration: expect.objectContaining({
          id: `${HP_RETREAT_ID}_${member.id}`,
          memberId: member.id,
          status: 'pending',
          qrToken: null,
        }),
        member: {
          id: member.id,
          phapDanh: 'Thiện Minh',
          theDanh: 'Nguyễn Văn A',
          dienThoai: '0912 345 678',
          sanghaType: 'tang',
          giaoPhamHePhaiRank: 'ty_kheo',
          thoGioiTyKheoYear: 1999,
          haLap: 7,
        },
        orgUnit: { id: 'gd-i', name: 'Giáo đoàn I', sortOrder: 1 },
        warnings: [],
      },
    ])
  })

  it('orders by R24: org unit, giáo phẩm, thọ giới year, hạ lạp key, pháp danh', async () => {
    await seedR24Members()
    expect(names(await list({}))).toEqual(R24_ORDER)
  })

  it.each([1, 2, 4, 9])('pages the R24 order with a cursor, limit %i', async (limit) => {
    await seedR24Members()
    const seen: Array<string | null> = []
    let cursor: string | undefined
    for (let pages = 0; pages < 20; pages += 1) {
      const page = await list({ limit, cursor })
      expect(page.items.length).toBeLessThanOrEqual(limit)
      seen.push(...names(page))
      if (page.nextCursor === null) break
      cursor = page.nextCursor
    }
    expect(seen).toEqual(R24_ORDER)
  })

  it('stays stable while a registration is added between pages', async () => {
    await seedR24Members()
    const first = await list({ limit: 3 })
    await seedPeople(HP_RETREAT_ID, person({ rank: 'hoa_thuong', phapDanh: 'Z-new' }))
    const second = await list({ limit: 3, cursor: first.nextCursor! })
    // Z-new sorts before the cursor, so the next page is unchanged.
    expect(names(first)).toEqual(['B', 'A', 'C'])
    expect(names(second)).toEqual(['D', 'E', 'Y'])
  })

  it.each([
    ['phapDanh', 'asc', ['A', 'A-first', 'a-second', 'B', 'C', 'D', 'E', 'X', 'Y']],
    ['phapDanh', 'desc', ['Y', 'X', 'E', 'D', 'C', 'B', 'a-second', 'A-first', 'A']],
    ['giaoPham', 'asc', ['E', 'A', 'B']],
  ] as const)('sorts by %s %s and pages through it (R25)', async (sort, sortDir, expected) => {
    await seedR24Members()
    const all = names(await list({ sort, sortDir, limit: 100 }))
    expect(all.slice(0, expected.length)).toEqual(expected)
    const paged: Array<string | null> = []
    let cursor: string | undefined
    do {
      const page = await list({ sort, sortDir, limit: 4, cursor })
      paged.push(...names(page))
      cursor = page.nextCursor ?? undefined
    } while (cursor)
    expect(paged).toEqual(all)
  })

  it.each(['theDanh', 'dienThoai', 'orgUnit', 'thoGioiTyKheo', 'haLap', 'status', 'createdAt'] as const)(
    'accepts sort %s in both directions',
    async (sort) => {
      await seedR24Members()
      const asc = await list({ sort, sortDir: 'asc', limit: 100 })
      const desc = await list({ sort, sortDir: 'desc', limit: 100 })
      expect(asc.items).toHaveLength(9)
      expect(desc.items.map((item) => item.registration.id)).toEqual(
        asc.items.map((item) => item.registration.id).reverse(),
      )
    },
  )

  it('rejects an unknown sort, a bad status, a bad limit and a cursor from another sort', async () => {
    await seedR24Members()
    await expectDomainError(list({ sort: 'cccd' }), 'INVALID_INPUT')
    await expectDomainError(list({ status: 'cancelled' }), 'INVALID_INPUT')
    await expectDomainError(list({ limit: 0 }), 'INVALID_INPUT')
    await expectDomainError(list({ cursor: 'garbage' }), 'INVALID_INPUT')
    const page = await list({ limit: 2 })
    await expectDomainError(list({ cursor: page.nextCursor!, sort: 'phapDanh' }), 'INVALID_INPUT')
  })

  it('filters by status', async () => {
    const [a, b] = await seedPeople(HP_RETREAT_ID, person({ phapDanh: 'A' }), person({ phapDanh: 'B' }), person({ phapDanh: 'C' }))
    await callData('registrations/review', { ids: [a!.id], status: 'approved' }, hePhaiAdmin)
    await callData('registrations/review', { ids: [b!.id], status: 'rejected' }, hePhaiAdmin)
    expect(names(await list({ status: 'approved' }))).toEqual(['A'])
    expect(names(await list({ status: 'rejected' }))).toEqual(['B'])
    expect(names(await list({ status: 'pending' }))).toEqual(['C'])
  })

  describe('search q', () => {
    beforeEach(async () => {
      await seedPeople(
        HP_RETREAT_ID,
        person({ phapDanh: 'Thiện Minh', theDanh: 'Nguyễn Văn An', dienThoai: '0912345678' }),
        person({ phapDanh: 'Giác Hạnh', theDanh: 'Trần Văn Bình', dienThoai: '0987654321' }),
        person({ phapDanh: 'Tịnh_Tâm', theDanh: '100% Lê' }),
      )
    })

    // SQLite LIKE folds the case of ASCII letters only.
    it('matches pháp danh and thế danh, ignoring ASCII case', async () => {
      expect(names(await list({ q: 'thiện' }))).toEqual(['Thiện Minh'])
      expect(names(await list({ q: 'văn' }))).toEqual(['Giác Hạnh', 'Thiện Minh'])
      expect(names(await list({ q: 'BÌNH' }))).toEqual([])
      expect(names(await list({ q: 'TRẦN văn B' }))).toEqual([])
      expect(names(await list({ q: 'MINH' }))).toEqual(['Thiện Minh'])
    })

    it('matches the phone however it is typed', async () => {
      expect(names(await list({ q: '0912345678' }))).toEqual(['Thiện Minh'])
      expect(names(await list({ q: '+84 987 654 321' }))).toEqual(['Giác Hạnh'])
      expect(names(await list({ q: '4567' }))).toEqual(['Thiện Minh'])
    })

    it('treats % and _ literally', async () => {
      expect(names(await list({ q: '%' }))).toEqual(['Tịnh_Tâm'])
      expect(names(await list({ q: '_' }))).toEqual(['Tịnh_Tâm'])
      expect(names(await list({ q: 'x%' }))).toEqual([])
    })

    it('keeps the stats of the whole scope', async () => {
      const result = await list({ q: 'thiện' })
      expect(result.stats).toEqual({ total: 3, pending: 3, approved: 0, rejected: 0 })
    })
  })

  describe('scope (AC18)', () => {
    beforeEach(async () => {
      await seedPeople(
        HP_RETREAT_ID,
        person({ phapDanh: 'I-1' }),
        person({ phapDanh: 'I-2' }),
        person({ orgUnitId: 'gd-ii', phapDanh: 'II-1' }),
      )
      const [approved] = await seedPeople(HP_RETREAT_ID, person({ phapDanh: 'I-3' }), person({ phapDanh: 'I-4' }))
      await callData('registrations/review', { ids: [approved!.id], status: 'approved' }, hePhaiAdmin)
    })

    it('shows hệ phái scope every org unit, or the one it filters by', async () => {
      expect(await list({})).toMatchObject({ stats: { total: 5, pending: 4, approved: 1, rejected: 0 } })
      expect(names(await list({}, secretary))).toEqual(['I-1', 'I-2', 'I-3', 'I-4', 'II-1'])
      const filtered = await list({ orgUnitId: 'gd-ii' })
      expect(names(filtered)).toEqual(['II-1'])
      expect(filtered.stats).toEqual({ total: 1, pending: 1, approved: 0, rejected: 0 })
    })

    it('forces a giáo đoàn admin to their own org unit', async () => {
      const result = await list({}, gdAdmin)
      expect(names(result)).toEqual(['I-1', 'I-2', 'I-3', 'I-4'])
      expect(result.stats).toEqual({ total: 4, pending: 3, approved: 1, rejected: 0 })
      expect(names(await list({ orgUnitId: 'gd-i' }, gdAdmin))).toEqual(['I-1', 'I-2', 'I-3', 'I-4'])
      expect(names(await list({}, gdIiAdmin))).toEqual(['II-1'])
    })

    it('refuses a giáo đoàn admin asking for another org unit', async () => {
      await expectDomainError(list({ orgUnitId: 'gd-ii' }, gdAdmin), 'FORBIDDEN')
    })

    it('refuses anon and kiểm soát, and a giáo đoàn admin on another giáo đoàn’s retreat', async () => {
      await expectDomainError(list({}, anon), 'FORBIDDEN')
      await expectDomainError(list({}, kiemSoat), 'FORBIDDEN')
      await seedRetreats(openRetreat({ orgUnitId: 'gd-ii', code: 'gd-ii-code', id: 'r-gd-ii' }))
      await expectDomainError(
        callData('registrations/list', { retreatId: 'r-gd-ii' }, gdAdmin),
        'FORBIDDEN',
      )
    })

    it('is NOT_FOUND for a missing retreat and rejects a missing retreatId', async () => {
      await expectDomainError(callData('registrations/list', { retreatId: 'nope' }, hePhaiAdmin), 'NOT_FOUND')
      await expectDomainError(callData('registrations/list', {}, hePhaiAdmin), 'INVALID_INPUT')
    })
  })

  describe('eligibility warnings (R17, AC16)', () => {
    const doiTuong: RetreatDoiTuong = { gioiBo: 'tang', minGiaoPham: 'ty_kheo', minHaLap: 10, ghiChu: '' }
    const members = () => [
      person({ phapDanh: 'ok', rank: 'dai_duc', haLap: 12 }),
      person({ phapDanh: 'boundary', rank: 'ty_kheo', haLap: 10 }),
      person({ phapDanh: 'ni', sanghaType: 'ni', rank: 'ni_su', haLap: 12 }),
      person({ phapDanh: 'no-rank', haLap: 12 }),
      person({ phapDanh: 'sa-di', rank: 'sa_di', haLap: 12 }),
      person({ phapDanh: 'unknown-rank', rank: 'weird', haLap: 12 }),
      person({ phapDanh: 'low-ha-lap', rank: 'ty_kheo', haLap: 5 }),
      person({ phapDanh: 'no-ha-lap', rank: 'ty_kheo' }),
      person({ phapDanh: 'ni-low', sanghaType: 'ni', rank: 'sa_di_ni', haLap: 1 }),
    ]

    beforeEach(async () => {
      await clearData()
      await seedRetreats(openHePhaiRetreat({ doiTuong }))
      await seedPeople(HP_RETREAT_ID, ...members())
    })

    it('shows the warnings of every row without filtering', async () => {
      const result = await list({ limit: 100 })
      const warnings = Object.fromEntries(result.items.map((item) => [item.member.phapDanh, item.warnings]))
      expect(warnings).toEqual({
        ok: [],
        boundary: [],
        ni: ['wrong_gioi_bo'],
        'no-rank': ['missing_giao_pham_or_ha_lap'],
        'sa-di': ['insufficient_giao_pham'],
        'unknown-rank': ['insufficient_giao_pham'],
        'low-ha-lap': ['insufficient_ha_lap'],
        'no-ha-lap': ['missing_giao_pham_or_ha_lap'],
        'ni-low': ['wrong_gioi_bo', 'insufficient_giao_pham', 'insufficient_ha_lap'],
      })
    })

    it('warningsOnly keeps exactly the rows the domain rule warns about', async () => {
      const all = await list({ limit: 100 })
      const expected = all.items
        .filter((item) => retreatEligibilityWarnings(doiTuong, { ...item.member, giaoPhamHePhaiRank: item.member.giaoPhamHePhaiRank }).length > 0)
        .map((item) => item.member.phapDanh)
      expect(expected).toHaveLength(7)
      const filtered = await list({ warningsOnly: true, limit: 100 })
      expect(names(filtered).sort()).toEqual([...expected].sort())
      expect(filtered.items.every((item) => item.warnings.length > 0)).toBe(true)
      expect(filtered.stats?.total).toBe(9)
    })

    it('pages warningsOnly with a cursor', async () => {
      const seen: Array<string | null> = []
      let cursor: string | undefined
      do {
        const page = await list({ warningsOnly: true, limit: 3, cursor })
        seen.push(...names(page))
        cursor = page.nextCursor ?? undefined
      } while (cursor)
      expect(seen).toHaveLength(7)
      expect(new Set(seen).size).toBe(7)
    })

    it('warningsOnly is empty when the retreat sets no audience limits', async () => {
      await clearData()
      await seedRetreats(openHePhaiRetreat())
      await seedPeople(HP_RETREAT_ID, ...members())
      expect(names(await list({ warningsOnly: true }))).toEqual([])
    })

    it('never blocks approving a member with warnings', async () => {
      const warned = await list({ warningsOnly: true, limit: 100 })
      const ids = warned.items.map((item) => item.registration.id)
      const reviewed = await callData<RetreatRegistration[]>(
        'registrations/review',
        { ids, status: 'approved' },
        hePhaiAdmin,
      )
      expect(reviewed.every((registration) => registration.status === 'approved')).toBe(true)
    })
  })

  describe('query plans', () => {
    const doiTuong: RetreatDoiTuong = { gioiBo: 'ni', minGiaoPham: 'dai_duc', minHaLap: 3, ghiChu: '' }

    beforeEach(async () => {
      await clearData()
      await seedRetreats(openHePhaiRetreat({ doiTuong }))
      await seedR24Members()
    })

    it.each([
      ['default order, hệ phái', {}, hePhaiAdmin],
      ['default order, giáo đoàn admin', {}, gdAdmin],
      ['org filter', { orgUnitId: 'gd-iii' }, hePhaiAdmin],
      ['status filter', { status: 'approved' }, hePhaiAdmin],
      ['search', { q: 'thiện' }, hePhaiAdmin],
      ['warningsOnly', { warningsOnly: true }, hePhaiAdmin],
      ['sort by pháp danh', { sort: 'phapDanh', sortDir: 'desc' }, hePhaiAdmin],
    ])('uses indexes: %s', async (_, body, caller) => {
      const first = await list({ limit: 2, ...body }, caller)
      const cursor = first.nextCursor ?? undefined
      const plans = await queryPlansOf(
        'registrations/list',
        { retreatId: HP_RETREAT_ID, limit: 2, ...body, ...(cursor ? { cursor } : {}) },
        caller,
      )
      expect(plans.length).toBeGreaterThan(1)
      expect(fullTableScans(plans)).toEqual([])
    })
  })
})

describe('registrations/search-members (R11)', () => {
  const search = (body: Record<string, unknown>, caller = gdAdmin, retreatId = RETREAT_ID) =>
    callData<{ items: RegistrationMemberHit[] }>('registrations/search-members', { retreatId, ...body }, caller)
  const ids = async (...args: Parameters<typeof search>) => (await search(...args)).items.map((hit) => hit.phapDanh)

  beforeEach(async () => {
    await seedRetreats(openRetreat(), openHePhaiRetreat())
    await seedMembers(
      person({ phapDanh: 'Thiện Minh', theDanh: 'Nguyễn Văn An', dienThoai: '0912345678', cccd: '079111222333' }),
      person({ phapDanh: 'Thiện Hạnh', orgUnitId: 'gd-ii', dienThoai: '0988000111' }),
      person({ phapDanh: 'Giác Tâm', dienThoai: '0977000222' }),
    )
  })

  it('finds members by pháp danh, thế danh, phone and CCCD, with lean fields', async () => {
    expect(await ids({ q: 'thiện' })).toEqual(['Thiện Minh'])
    expect(await ids({ q: 'văn an' })).toEqual(['Thiện Minh'])
    expect(await ids({ q: '0912 345 678' })).toEqual(['Thiện Minh'])
    expect(await ids({ q: '079111222' })).toEqual(['Thiện Minh'])
    const [hit] = (await search({ q: 'Thiện Minh' })).items
    expect(hit).toEqual({
      id: expect.any(String),
      phapDanh: 'Thiện Minh',
      theDanh: 'Nguyễn Văn An',
      dienThoai: '0912345678',
      sanghaType: 'tang',
      giaoPhamHePhaiRank: null,
      thoGioiTyKheoYear: null,
      haLap: null,
      orgUnitId: 'gd-i',
      orgUnitName: null,
      registrationStatus: null,
    })
  })

  it('keeps a giáo đoàn admin to their own org unit, and a giáo đoàn retreat to its org unit', async () => {
    expect(await ids({ q: 'thiện' }, gdAdmin, HP_RETREAT_ID)).toEqual(['Thiện Minh'])
    expect(await ids({ q: 'thiện' }, hePhaiAdmin, RETREAT_ID)).toEqual(['Thiện Minh'])
    expect(await ids({ q: 'thiện' }, hePhaiAdmin, HP_RETREAT_ID)).toEqual(['Thiện Hạnh', 'Thiện Minh'])
    expect(await ids({ q: 'thiện' }, gdIiAdmin, HP_RETREAT_ID)).toEqual(['Thiện Hạnh'])
  })

  it('keeps a hệ phái retreat to its participating org units and honours an org filter', async () => {
    await seedRetreats(openHePhaiRetreat({ id: 'r-hp-ii', code: 'hpii', participatingOrgUnitIds: ['gd-ii'] }))
    expect(await ids({ q: 'thiện' }, hePhaiAdmin, 'r-hp-ii')).toEqual(['Thiện Hạnh'])
    expect(await ids({ q: 'thiện', orgUnitId: 'gd-i' }, hePhaiAdmin, 'r-hp-ii')).toEqual([])
    expect(await ids({ q: 'thiện', orgUnitId: 'gd-ii' }, hePhaiAdmin, HP_RETREAT_ID)).toEqual(['Thiện Hạnh'])
  })

  it('is empty for a hệ phái retreat without participating org units', async () => {
    await seedRetreats(openHePhaiRetreat({ id: 'r-hp-none', code: 'none', participatingOrgUnitIds: [] }))
    expect(await ids({ q: 'thiện' }, hePhaiAdmin, 'r-hp-none')).toEqual([])
  })

  it('shows whether the member is already registered (a cancelled one is free again)', async () => {
    const [minh] = (await search({ q: 'Thiện Minh' })).items
    const [tam] = (await search({ q: 'Giác Tâm' })).items
    await seedRegistrations(
      registrationOf(person({ ...({ id: minh!.id } as Partial<Member>) }), RETREAT_ID, { memberId: minh!.id }),
      registrationOf(person(), RETREAT_ID, {
        memberId: tam!.id,
        status: 'cancelled',
        cancelledBy: 'x',
        cancelledAt: NOW,
      }),
    )
    expect((await search({ q: 'Thiện Minh' })).items[0]!.registrationStatus).toBe('pending')
    expect((await search({ q: 'Giác Tâm' })).items[0]!.registrationStatus).toBeNull()
  })

  it('limits the hits', async () => {
    await seedMembers(...Array.from({ length: 5 }, (_, i) => person({ phapDanh: `Chân ${i}` })))
    expect(await ids({ q: 'chân', limit: 3 })).toEqual(['Chân 0', 'Chân 1', 'Chân 2'])
  })

  it('refuses anon, kiểm soát and a giáo đoàn admin asking for another org unit or retreat', async () => {
    await expectDomainError(search({ q: 'thiện' }, anon), 'FORBIDDEN')
    await expectDomainError(search({ q: 'thiện' }, kiemSoat), 'FORBIDDEN')
    await expectDomainError(search({ q: 'thiện', orgUnitId: 'gd-ii' }, gdAdmin), 'FORBIDDEN')
    await expectDomainError(search({ q: 'thiện' }, gdIiAdmin), 'FORBIDDEN')
  })

  it.each([
    ['a missing retreat', { retreatId: 'nope', q: 'thiện' }, 'NOT_FOUND'],
    ['a missing q', {}, 'INVALID_INPUT'],
    ['a one-character q', { q: 'a' }, 'INVALID_INPUT'],
    ['a blank q', { q: '   ' }, 'INVALID_INPUT'],
    ['a bad limit', { q: 'thiện', limit: 0 }, 'INVALID_INPUT'],
  ] as const)('rejects %s', async (_, body, code) => {
    await expectDomainError(callData('registrations/search-members', { retreatId: RETREAT_ID, ...body }, gdAdmin), code)
  })

  it.each([
    ['giáo đoàn admin', gdAdmin, RETREAT_ID, { q: 'thiện' }],
    ['hệ phái, all org units', hePhaiAdmin, HP_RETREAT_ID, { q: 'thiện' }],
    ['hệ phái, phone', hePhaiAdmin, HP_RETREAT_ID, { q: '0912345678' }],
  ])('uses indexes: %s', async (_, caller, retreatId, body) => {
    const plans = await queryPlansOf('registrations/search-members', { retreatId, ...body }, caller)
    expect(plans.length).toBeGreaterThan(1)
    expect(fullTableScans(plans)).toEqual([])
  })
})
