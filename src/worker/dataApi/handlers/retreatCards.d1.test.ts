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
import type { Member } from '#/domain/types'
import type { Retreat } from '#/domain/retreat'
import type { RetreatCardAttendee, RetreatCardListMeta } from '#/domain/retreatCard'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import { memberToRow } from '../rows/member'
import { registrationToRow } from '../rows/registration'
import { retreatToRow } from '../rows/retreat'
import { clearData, insertStatement } from '../test/db'
import { callData, expectDomainError, fullTableScans, queryPlansOf } from '../test/callData'

const HP = 'r-hp-cards'
const GD = 'r-gd-cards'
const gdIiAdmin = signedIn('gd-ii-admin', { role: 'giao_doan_admin', orgUnitId: 'gd-ii' })
const NOW = '2026-07-25T03:00:00.000Z'

type ListResult = { retreat: RetreatCardListMeta; items: RetreatCardAttendee[] }
type MyCardResult = { retreat: RetreatCardListMeta; card: RetreatCardAttendee }

const finalizedHePhai = (overrides: Partial<Retreat> = {}) =>
  hePhaiRetreatDraft({
    id: HP,
    code: 'hpc',
    status: 'finalized',
    name: 'Khoa He Phai Cards',
    finalizedAt: NOW,
    ...overrides,
  })

const finalizedGiaoDoan = (overrides: Partial<Retreat> = {}) =>
  retreatDraft({
    id: GD,
    code: 'gdc',
    status: 'finalized',
    name: 'Khoa Giao Doan Cards',
    finalizedAt: NOW,
    ...overrides,
  })

async function seed(table: string, rows: Record<string, never>[]): Promise<void> {
  if (rows.length === 0) return
  await env.DB.batch(rows.map((row) => insertStatement(table, row)))
}
const seedRetreats = (...retreats: Retreat[]) => seed('retreats', retreats.map(retreatToRow) as never)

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
    cccd: String(400000000000 + seq),
    phapDanh: `Phap ${seq}`,
    theDanh: `The ${seq}`,
    photoPath: `members/m${seq}/photo.jpg`,
    ...member,
  })
  const token =
    registration.qrToken === undefined
      ? `${seq.toString(16).padStart(8, '0')}${'a'.repeat(56)}`
      : registration.qrToken
  const row = registrationDraft({
    retreatId,
    memberId: person.id,
    orgUnitId,
    status: 'approved',
    participation: 'official',
    qrToken: token,
    approvedBy: 'hp-admin',
    approvedAt: NOW,
    room: registration.room ?? `P.${seq}`,
    ...registration,
  })
  await seed('members', [memberToRow(person)] as never)
  await seed('retreat_registrations', [registrationToRow(row)] as never)
  return row
}

async function registrationRow(id: string) {
  return env.DB.prepare(
    'SELECT participation, qr_token, withdraw_reason, version FROM retreat_registrations WHERE id = ?',
  )
    .bind(id)
    .first<{
      participation: string | null
      qr_token: string | null
      withdraw_reason: string | null
      version: number
    }>()
}

async function lastAction(retreatId: string) {
  return env.DB.prepare(
    'SELECT action, note, org_unit_id, data FROM retreat_actions WHERE retreat_id = ? ORDER BY at DESC, id DESC LIMIT 1',
  )
    .bind(retreatId)
    .first<{ action: string; note: string | null; org_unit_id: string | null; data: string | null }>()
}

beforeEach(async () => {
  await clearData()
  seq = 0
})

describe('retreat-cards/list (R34, AC27)', () => {
  it('returns official attendees with qrToken and scopes giáo đoàn admins', async () => {
    await seedRetreats(finalizedHePhai())
    const a = await official(HP, 'gd-i')
    const b = await official(HP, 'gd-ii')
    await official(HP, 'gd-i', {}, { participation: 'withdrawn', qrToken: null, withdrawReason: 'x' })

    const all = await callData<ListResult>('retreat-cards/list', { retreatId: HP }, hePhaiAdmin)
    expect(all.items.map((item) => item.registrationId).sort()).toEqual([a.id, b.id].sort())
    expect(all.items.every((item) => item.qrToken.length === 64)).toBe(true)
    expect(all.items[0]?.member.photoPath).toMatch(/^members\//)

    const scoped = await callData<ListResult>('retreat-cards/list', { retreatId: HP }, gdAdmin)
    expect(scoped.items.map((item) => item.registrationId)).toEqual([a.id])

    const byOrg = await callData<ListResult>(
      'retreat-cards/list',
      { retreatId: HP, orgUnitId: 'gd-ii' },
      hePhaiAdmin,
    )
    expect(byOrg.items.map((item) => item.registrationId)).toEqual([b.id])

    const selected = await callData<ListResult>(
      'retreat-cards/list',
      { retreatId: HP, registrationIds: [b.id] },
      hePhaiAdmin,
    )
    expect(selected.items.map((item) => item.registrationId)).toEqual([b.id])
  })

  it('forbids anon and kiem_soat; giáo đoàn cannot list another org', async () => {
    await seedRetreats(finalizedHePhai())
    await official(HP, 'gd-i')
    await expectDomainError(callData('retreat-cards/list', { retreatId: HP }, anon), 'FORBIDDEN')
    await expectDomainError(callData('retreat-cards/list', { retreatId: HP }, kiemSoat), 'FORBIDDEN')
    await expectDomainError(
      callData('retreat-cards/list', { retreatId: HP, orgUnitId: 'gd-i' }, gdIiAdmin),
      'FORBIDDEN',
    )
  })

  it('uses an index (no bare SCAN of retreat_registrations)', async () => {
    await seedRetreats(finalizedHePhai())
    await official(HP, 'gd-i')
    const plans = await queryPlansOf('retreat-cards/list', { retreatId: HP }, hePhaiAdmin)
    expect(fullTableScans(plans)).toEqual([])
  })
})

describe('registrations/reissue-qr and withdraw (R16, R33, AC28)', () => {
  it('reissues a new token and invalidates the old one', async () => {
    await seedRetreats(finalizedGiaoDoan())
    const row = await official(GD, 'gd-i')
    const before = row.qrToken!

    const card = await callData<RetreatCardAttendee>(
      'registrations/reissue-qr',
      { id: row.id },
      gdAdmin,
    )
    expect(card.qrToken).toMatch(/^[0-9a-f]{64}$/)
    expect(card.qrToken).not.toBe(before)
    expect(await registrationRow(row.id)).toMatchObject({
      qr_token: card.qrToken,
      participation: 'official',
      version: 2,
    })
    expect(await lastAction(GD)).toMatchObject({
      action: 'reissue_qr',
      org_unit_id: 'gd-i',
    })
  })

  it('withdraws with reason, clears the token, and logs the action', async () => {
    await seedRetreats(finalizedHePhai())
    const row = await official(HP, 'gd-i')

    const updated = await callData<RetreatRegistration>(
      'registrations/withdraw',
      { id: row.id, reason: '  Bệnh  ' },
      hePhaiAdmin,
    )
    expect(updated).toMatchObject({
      id: row.id,
      participation: 'withdrawn',
      qrToken: null,
      withdrawReason: 'Bệnh',
    })
    expect(await registrationRow(row.id)).toMatchObject({
      participation: 'withdrawn',
      qr_token: null,
      withdraw_reason: 'Bệnh',
    })
    expect(await lastAction(HP)).toMatchObject({
      action: 'withdraw',
      note: 'Bệnh',
      org_unit_id: 'gd-i',
    })

    const list = await callData<ListResult>('retreat-cards/list', { retreatId: HP }, hePhaiAdmin)
    expect(list.items).toEqual([])
  })

  it('refuses blank reason, wrong org, and non-finalized retreats', async () => {
    await seedRetreats(finalizedHePhai(), retreatDraft({ id: 'r-open', status: 'open', code: 'opn' }))
    const ok = await official(HP, 'gd-i')
    const openReg = await official('r-open', 'gd-i')

    await expectDomainError(
      callData('registrations/withdraw', { id: ok.id, reason: '  ' }, hePhaiAdmin),
      'INVALID_INPUT',
    )
    await expectDomainError(
      callData('registrations/withdraw', { id: ok.id, reason: 'x' }, gdIiAdmin),
      'FORBIDDEN',
    )
    await expectDomainError(
      callData('registrations/reissue-qr', { id: openReg.id }, hePhaiAdmin),
      'INVALID_STATUS',
    )
  })
})

describe('my-retreats/card (R35, R52, AC29)', () => {
  const PHONE = '0901000001'
  const CCCD = '079100000001'
  const DOB = '1990-02-02'

  async function seedMemberAndSession() {
    const person = memberDraft({
      orgUnitId: 'gd-i',
      cccd: CCCD,
      dienThoai: PHONE,
      ngaySinh: DOB,
      status: 'locked',
      phapDanh: 'Phap Me',
    })
    await seed('members', [memberToRow(person)] as never)
    const session = await callData<{ sessionToken: string; memberId: string }>(
      'member-session/verify',
      { phone: PHONE, cccd: CCCD, ngaySinh: DOB },
      null,
      NOW,
    )
    return { person, session }
  }

  async function officialForMember(
    retreatId: string,
    person: Member,
    registration: Partial<RetreatRegistration> = {},
  ): Promise<RetreatRegistration> {
    seq += 1
    const token =
      registration.qrToken === undefined
        ? `${seq.toString(16).padStart(8, '0')}${'a'.repeat(56)}`
        : registration.qrToken
    const row = registrationDraft({
      retreatId,
      memberId: person.id,
      orgUnitId: person.orgUnitId,
      status: 'approved',
      participation: 'official',
      qrToken: token,
      approvedBy: 'hp-admin',
      approvedAt: NOW,
      room: 'P.me',
      ...registration,
    })
    await seed('retreat_registrations', [registrationToRow(row)] as never)
    return row
  }

  it('returns the member own electronic card and rejects others', async () => {
    await seedRetreats(finalizedHePhai())
    const { person, session } = await seedMemberAndSession()
    const own = await officialForMember(HP, person)
    const other = await official(HP, 'gd-i')

    const result = await callData<MyCardResult>(
      'my-retreats/card',
      { sessionToken: session.sessionToken, registrationId: own.id },
      null,
      NOW,
    )
    expect(result.card.registrationId).toBe(own.id)
    expect(result.card.qrToken).toBe(own.qrToken)

    await expectDomainError(
      callData(
        'my-retreats/card',
        { sessionToken: session.sessionToken, registrationId: other.id },
        null,
        NOW,
      ),
      'FORBIDDEN',
    )
  })

  it('hides the card after finish', async () => {
    await seedRetreats(
      hePhaiRetreatDraft({
        id: HP,
        code: 'hpc',
        status: 'finished',
        name: 'Done',
        finalizedAt: NOW,
        finishedAt: NOW,
      }),
    )
    const { person, session } = await seedMemberAndSession()
    const own = await officialForMember(HP, person)
    await expectDomainError(
      callData(
        'my-retreats/card',
        { sessionToken: session.sessionToken, registrationId: own.id },
        null,
        NOW,
      ),
      'NOT_FOUND',
    )
  })
})
