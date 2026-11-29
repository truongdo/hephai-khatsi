import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  MEMBER_ID,
  RETREAT_ID,
  hePhaiRetreatDraft,
  memberDraft,
  registrationDraft,
  retreatDraft,
} from '#/domain/authz/testFixtures'
import { VERIFICATION_GENERIC_ERROR, VERIFICATION_MAX_FAILURES } from '#/domain/memberVerification'
import type { Retreat } from '#/domain/retreat'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type { Member } from '#/domain/types'
import { memberToRow } from '../rows/member'
import { registrationToRow } from '../rows/registration'
import { retreatToRow } from '../rows/retreat'
import { clearData, insertStatement } from '../test/db'
import {
  callData,
  expectDomainError,
  fullTableScans,
  queryPlansOf,
} from '../test/callData'
import type { MyRetreatListItem, PublicOpenRetreatItem } from './publicRetreats'

const IN_WINDOW = '2026-07-10T00:00:00.000Z'
const PHONE = '0912345678'
const CCCD = '012345678901'
const DOB = '1990-01-15'

const openSelfRetreat = (overrides: Partial<Retreat> = {}) => {
  const id = overrides.id ?? RETREAT_ID
  return retreatDraft({
    id,
    // Unique per id — retreats.code is UNIQUE.
    code: id.length >= 6 ? id.slice(0, 6) : id.padEnd(6, '0'),
    status: 'open',
    quyenDangKy: 'both',
    dangKyMoTu: '2026-07-01T00:00:00.000Z',
    dangKyDongLuc: '2026-07-20T00:00:00.000Z',
    ...overrides,
  })
}

const memberWithPhone = (overrides: Partial<Member> = {}) =>
  memberDraft({
    dienThoai: PHONE,
    cccd: CCCD,
    ngaySinh: DOB,
    ...overrides,
  })

async function seed(table: string, rows: Record<string, unknown>[]): Promise<void> {
  await env.DB.batch(rows.map((row) => insertStatement(table, row as never)))
}
const seedRetreats = (...retreats: Retreat[]) => seed('retreats', retreats.map(retreatToRow))
const seedMembers = (...members: Member[]) => seed('members', members.map(memberToRow))
const seedRegistrations = (...registrations: RetreatRegistration[]) =>
  seed('retreat_registrations', registrations.map(registrationToRow))

async function verifySession(phone = PHONE, cccd = CCCD, ngaySinh = DOB) {
  return callData<{ sessionToken: string; expiresAt: string; memberId: string }>(
    'member-session/verify',
    { phone, cccd, ngaySinh },
    null,
    IN_WINDOW,
  )
}

beforeEach(async () => {
  await clearData()
})

describe('public-retreats/list-open (AC7)', () => {
  it('lists only open retreats inside the window that allow self registration', async () => {
    await seedRetreats(
      openSelfRetreat({ id: 'open-ok', name: 'Open OK' }),
      openSelfRetreat({
        id: 'proxy-only',
        name: 'Proxy',
        quyenDangKy: 'proxy_only',
      }),
      openSelfRetreat({
        id: 'outside',
        name: 'Outside',
        dangKyMoTu: '2026-08-01T00:00:00.000Z',
        dangKyDongLuc: '2026-08-10T00:00:00.000Z',
      }),
      retreatDraft({ id: 'closed', code: 'closed', status: 'closed', name: 'Closed' }),
      retreatDraft({ id: 'draft', code: 'draft0', status: 'draft', name: 'Draft' }),
    )

    const { items } = await callData<{ items: PublicOpenRetreatItem[] }>(
      'public-retreats/list-open',
      {},
      null,
      IN_WINDOW,
    )
    expect(items.map((item) => item.id)).toEqual(['open-ok'])
    expect(items[0]).toMatchObject({
      name: 'Open OK',
      type: 'giao_doan',
      dangKyDongLuc: '2026-07-20T00:00:00.000Z',
    })
  })

  it('uses an index for the open list (no SCAN retreats)', async () => {
    await seedRetreats(openSelfRetreat())
    const plans = await queryPlansOf('public-retreats/list-open', {}, null, IN_WINDOW)
    expect(plans.length).toBeGreaterThan(0)
    expect(fullTableScans(plans)).toEqual([])
  })
})

describe('member-session start/verify (AC8, R51, R53)', () => {
  beforeEach(async () => {
    await seedMembers(memberWithPhone())
  })

  it('start reports found for a unique phone', async () => {
    const result = await callData<{ outcome: string }>(
      'member-session/start',
      { phone: PHONE },
      null,
      IN_WINDOW,
    )
    expect(result).toEqual({ outcome: 'found' })
  })

  it('start reports not_found when no member matches', async () => {
    const result = await callData<{ outcome: string }>(
      'member-session/start',
      { phone: '0987654321' },
      null,
      IN_WINDOW,
    )
    expect(result).toEqual({ outcome: 'not_found' })
  })

  it('verify returns a session when phone + CCCD + DOB match', async () => {
    const result = await verifySession()
    expect(result.memberId).toBe(MEMBER_ID)
    expect(result.sessionToken.length).toBeGreaterThan(20)
    expect(result.expiresAt > IN_WINDOW).toBe(true)
  })

  it('verify returns one generic error when CCCD or DOB is wrong', async () => {
    await expectDomainError(
      callData('member-session/verify', { phone: PHONE, cccd: CCCD, ngaySinh: '1991-01-01' }, null, IN_WINDOW),
      'INVALID_INPUT',
    )
    await expect(
      callData('member-session/verify', { phone: PHONE, cccd: '999999999999', ngaySinh: DOB }, null, IN_WINDOW),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT', message: VERIFICATION_GENERIC_ERROR })
  })

  it('blocks after too many failed verifies (R53)', async () => {
    for (let i = 0; i < VERIFICATION_MAX_FAILURES; i++) {
      await expectDomainError(
        callData(
          'member-session/verify',
          { phone: PHONE, cccd: CCCD, ngaySinh: '1999-01-01' },
          null,
          IN_WINDOW,
        ),
        'INVALID_INPUT',
      )
    }
    await expectDomainError(
      callData(
        'member-session/verify',
        { phone: PHONE, cccd: CCCD, ngaySinh: DOB },
        null,
        IN_WINDOW,
      ),
      'INVALID_STATUS',
    )
  })

  it('looks up members by phone with an index (no SCAN members)', async () => {
    const plans = await queryPlansOf(
      'member-session/start',
      { phone: PHONE },
      null,
      IN_WINDOW,
    )
    expect(fullTableScans(plans)).toEqual([])
  })
})

describe('my-retreats/register (AC9, AC10, AC11)', () => {
  beforeEach(async () => {
    await seedMembers(memberWithPhone())
    await seedRetreats(openSelfRetreat())
  })

  it('registers via session with assertCanRegister (AC10 happy path)', async () => {
    const { sessionToken } = await verifySession()
    const registration = await callData<RetreatRegistration>(
      'my-retreats/register',
      { sessionToken, retreatId: RETREAT_ID, extraAnswers: {} },
      null,
      IN_WINDOW,
    )
    expect(registration).toMatchObject({
      id: `${RETREAT_ID}_${MEMBER_ID}`,
      memberId: MEMBER_ID,
      status: 'pending',
      registeredVia: 'self',
    })
  })

  it('rejects a member from another giáo đoàn even via direct API (AC9)', async () => {
    await seedMembers(
      memberWithPhone({
        id: 'gd-ii_tang_012345678902',
        orgUnitId: 'gd-ii',
        cccd: '012345678902',
        dienThoai: '0911111111',
      }),
    )
    const { sessionToken } = await callData<{ sessionToken: string }>(
      'member-session/verify',
      { phone: '0911111111', cccd: '012345678902', ngaySinh: DOB },
      null,
      IN_WINDOW,
    )
    await expectDomainError(
      callData(
        'my-retreats/register',
        { sessionToken, retreatId: RETREAT_ID, extraAnswers: {} },
        null,
        IN_WINDOW,
      ),
      'FORBIDDEN',
    )
  })

  it('rejects he_phai when org unit is not participating (AC9)', async () => {
    await seedRetreats(
      hePhaiRetreatDraft({
        id: 'hp1',
        code: 'hp0001',
        status: 'open',
        quyenDangKy: 'both',
        participatingOrgUnitIds: ['gd-ii'],
        dangKyMoTu: '2026-07-01T00:00:00.000Z',
        dangKyDongLuc: '2026-07-20T00:00:00.000Z',
      }),
    )
    const { sessionToken } = await verifySession()
    await expectDomainError(
      callData(
        'my-retreats/register',
        { sessionToken, retreatId: 'hp1', extraAnswers: {} },
        null,
        IN_WINDOW,
      ),
      'FORBIDDEN',
    )
  })

  it('rejects outside the window and when closed (AC10)', async () => {
    // Narrow window so a register call can fall outside it while the 30-min session lives.
    await env.DB.prepare('DELETE FROM retreats WHERE id = ?').bind(RETREAT_ID).run()
    await seedRetreats(
      openSelfRetreat({
        dangKyMoTu: '2026-07-10T00:00:00.000Z',
        dangKyDongLuc: '2026-07-10T00:20:00.000Z',
      }),
    )
    const { sessionToken } = await verifySession()
    await expectDomainError(
      callData(
        'my-retreats/register',
        { sessionToken, retreatId: RETREAT_ID, extraAnswers: {} },
        null,
        '2026-07-10T00:25:00.000Z',
      ),
      'INVALID_INPUT',
    )

    await seedRetreats(openSelfRetreat({ id: 'r-closed', status: 'closed' }))
    await expectDomainError(
      callData(
        'my-retreats/register',
        { sessionToken, retreatId: 'r-closed', extraAnswers: {} },
        null,
        IN_WINDOW,
      ),
      'INVALID_STATUS',
    )
  })

  it('rejects missing/invalid typed extra answers (AC11)', async () => {
    await env.DB.prepare('DELETE FROM retreats WHERE id = ?').bind(RETREAT_ID).run()
    await seedRetreats(
      openSelfRetreat({
        extraFields: [
          { key: 'ngay_den', label: 'Ngày đến', kind: 'date', required: true },
          { key: 'so_nguoi', label: 'Số người', kind: 'number', required: false },
        ],
      }),
    )
    const { sessionToken } = await verifySession()
    await expectDomainError(
      callData(
        'my-retreats/register',
        { sessionToken, retreatId: RETREAT_ID, extraAnswers: {} },
        null,
        IN_WINDOW,
      ),
      'INVALID_INPUT',
    )
    await expectDomainError(
      callData(
        'my-retreats/register',
        {
          sessionToken,
          retreatId: RETREAT_ID,
          extraAnswers: { ngay_den: '04/01/2027', so_nguoi: 'x' },
        },
        null,
        IN_WINDOW,
      ),
      'INVALID_INPUT',
    )
    const ok = await callData<RetreatRegistration>(
      'my-retreats/register',
      {
        sessionToken,
        retreatId: RETREAT_ID,
        extraAnswers: { ngay_den: '2027-01-04', so_nguoi: 2 },
      },
      null,
      IN_WINDOW,
    )
    expect(ok.extraAnswers).toEqual({ ngay_den: '2027-01-04', so_nguoi: 2 })
  })
})

describe('my-retreats/cancel and re-register (AC13, R8, R14)', () => {
  beforeEach(async () => {
    await seedMembers(memberWithPhone())
    await seedRetreats(openSelfRetreat())
  })

  it('cancels a pending registration and allows re-register', async () => {
    const { sessionToken } = await verifySession()
    const created = await callData<RetreatRegistration>(
      'my-retreats/register',
      { sessionToken, retreatId: RETREAT_ID, extraAnswers: {} },
      null,
      IN_WINDOW,
    )
    const cancelled = await callData<RetreatRegistration>(
      'my-retreats/cancel',
      { sessionToken, registrationId: created.id },
      null,
      IN_WINDOW,
    )
    expect(cancelled.status).toBe('cancelled')
    expect(cancelled.cancelledBy).toBe(MEMBER_ID)

    const again = await callData<RetreatRegistration>(
      'my-retreats/register',
      { sessionToken, retreatId: RETREAT_ID, extraAnswers: { note: 'again' } },
      null,
      IN_WINDOW,
    )
    expect(again.status).toBe('pending')
    expect(again.extraAnswers).toEqual({ note: 'again' })
  })

  it('refuses cancel of another member registration (R52)', async () => {
    await seedRegistrations(
      registrationDraft({
        memberId: 'other-member',
        id: `${RETREAT_ID}_other-member`,
        status: 'pending',
      }),
    )
    const { sessionToken } = await verifySession()
    await expectDomainError(
      callData(
        'my-retreats/cancel',
        { sessionToken, registrationId: `${RETREAT_ID}_other-member` },
        null,
        IN_WINDOW,
      ),
      'FORBIDDEN',
    )
  })
})

describe('my-retreats/list', () => {
  it('returns the member registrations newest first and uses the member index', async () => {
    await seedMembers(memberWithPhone())
    await seedRetreats(
      openSelfRetreat({ id: 'r-a', name: 'A' }),
      openSelfRetreat({ id: 'r-b', name: 'B' }),
    )
    await seedRegistrations(
      registrationDraft({
        id: 'r-a_' + MEMBER_ID,
        retreatId: 'r-a',
        createdAt: '2026-07-01T00:00:00.000Z',
      }),
      registrationDraft({
        id: 'r-b_' + MEMBER_ID,
        retreatId: 'r-b',
        createdAt: '2026-07-05T00:00:00.000Z',
      }),
    )
    const { sessionToken } = await verifySession()
    const { items } = await callData<{ items: MyRetreatListItem[] }>(
      'my-retreats/list',
      { sessionToken },
      null,
      IN_WINDOW,
    )
    expect(items.map((item) => item.retreat.id)).toEqual(['r-b', 'r-a'])
    expect(items[0]?.displayStatus).toBe('pending')
    expect(items.map((item) => item.certificateNumber)).toEqual([null, null])

    const plans = await queryPlansOf('my-retreats/list', { sessionToken }, null, IN_WINDOW)
    expect(fullTableScans(plans)).toEqual([])
  })

  it('carries the certificate number of a completed registration', async () => {
    await seedMembers(memberWithPhone())
    await seedRetreats(openSelfRetreat({ id: 'r-a', name: 'A' }), openSelfRetreat({ id: 'r-b', name: 'B' }))
    await seedRegistrations(
      registrationDraft({
        id: 'r-a_' + MEMBER_ID,
        retreatId: 'r-a',
        participation: 'completed',
        createdAt: '2026-07-01T00:00:00.000Z',
      }),
      registrationDraft({ id: 'r-b_' + MEMBER_ID, retreatId: 'r-b', createdAt: '2026-07-05T00:00:00.000Z' }),
    )
    await env.DB.prepare(
      `INSERT INTO retreat_certificates (number, retreat_id, registration_id, member_id, issued_at, data)
       VALUES ('CN-1', 'r-a', ?, ?, ?, '{}')`,
    )
      .bind('r-a_' + MEMBER_ID, MEMBER_ID, IN_WINDOW)
      .run()
    const { sessionToken } = await verifySession()

    const { items } = await callData<{ items: MyRetreatListItem[] }>(
      'my-retreats/list',
      { sessionToken },
      null,
      IN_WINDOW,
    )

    expect(items.map((item) => item.certificateNumber)).toEqual([null, 'CN-1'])
  })

  it('requires a member session', async () => {
    await expectDomainError(
      callData('my-retreats/list', { sessionToken: 'missing-token' }, null, IN_WINDOW),
      'UNAUTHORIZED',
    )
  })
})
