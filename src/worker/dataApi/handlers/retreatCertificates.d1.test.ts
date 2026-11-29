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
import type { RetreatCertificateRecord } from '#/domain/retreatCertificate'
import type { Member } from '#/domain/types'
import { memberToRow } from '../rows/member'
import { registrationToRow } from '../rows/registration'
import { retreatToRow } from '../rows/retreat'
import { clearData, insertStatement } from '../test/db'
import { callData, expectDomainError, fullTableScans, queryPlansOf } from '../test/callData'

const GD = 'r-gd-cert'
const HP = 'r-hp-cert'
const gdIiAdmin = signedIn('gd-ii-admin', { role: 'giao_doan_admin', orgUnitId: 'gd-ii' })
const NOW = '2026-07-25T03:00:00.000Z'
const PHONE = '0901000001'
const CCCD = '079100000001'
const DOB = '1990-02-02'

const finishedGiaoDoan = () =>
  retreatDraft({
    id: GD,
    code: 'gdcert',
    status: 'finished',
    name: 'Khóa tu Giáo đoàn I',
    finalizedAt: NOW,
    finishedAt: NOW,
  })

const finishedHePhai = () =>
  hePhaiRetreatDraft({
    id: HP,
    code: 'hpcert',
    status: 'finished',
    name: 'Khóa tu Hệ phái',
    finalizedAt: NOW,
    finishedAt: NOW,
  })

async function seed(table: string, rows: Record<string, never>[]): Promise<void> {
  await env.DB.batch(rows.map((row) => insertStatement(table, row)))
}

function snapshot(number: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    retreatId: GD,
    retreatName: 'Khóa tu Giáo đoàn I',
    retreatType: 'giao_doan',
    retreatLoai: 'khac',
    retreatCode: 'gdcert',
    startDate: '2026-07-01',
    endDate: '2026-07-03',
    diaDiem: 'Tịnh xá',
    phapDanh: 'Minh Tâm',
    theDanh: 'Nguyễn Văn A',
    sanghaType: 'tang',
    giaoPhamHePhaiRank: null,
    orgUnitName: 'Giáo đoàn I',
    rate: 100,
    minRatePct: 80,
    signerName: 'Thích A',
    signatureImagePath: 'retreats/r-gd-cert/signature-aaaaaaaaaaaa.jpg',
    sealImagePath: null,
    certificateNumber: number,
    ...overrides,
  }
}

let seq = 0

type Seeded = { member: Member; registrationId: string; number: string }

/** A completed attendee with the certificate row `finish` writes. */
async function completed(
  number: string,
  options: { retreatId?: string; data?: Record<string, unknown>; member?: Partial<Member> } = {},
): Promise<Seeded> {
  const retreatId = options.retreatId ?? GD
  seq += 1
  const member = memberDraft({ orgUnitId: 'gd-i', cccd: String(400000000000 + seq), ...options.member })
  const registration = registrationDraft({
    id: `reg-${number}`,
    retreatId,
    memberId: member.id,
    orgUnitId: 'gd-i',
    status: 'approved',
    participation: 'completed',
  })
  await seed('members', [memberToRow(member)] as never)
  await seed('retreat_registrations', [registrationToRow(registration)] as never)
  await seed('retreat_certificates', [
    {
      number,
      retreat_id: retreatId,
      registration_id: registration.id,
      member_id: member.id,
      issued_at: NOW,
      data: JSON.stringify(options.data ?? snapshot(number, { retreatId })),
    },
  ] as never)
  return { member, registrationId: registration.id, number }
}

beforeEach(async () => {
  await clearData()
  seq = 0
})

describe('certificates/lookup (public, AC41)', () => {
  it('returns the lookup card to an anonymous caller', async () => {
    await seed('retreats', [retreatToRow(finishedGiaoDoan())] as never)
    await completed('CN-001')

    const result = await callData('certificates/lookup', { number: 'CN-001' }, anon)

    expect(result).toEqual({
      found: true,
      number: 'CN-001',
      danhXungPhapDanh: 'Minh Tâm',
      retreatName: 'Khóa tu Giáo đoàn I',
      dateRange: '01/07/2026 – 03/07/2026',
      issuer: 'Ban Thư ký Giáo đoàn',
    })
  })

  it('never returns SĐT, CCCD, ngày sinh or the member id, even if a snapshot carried them', async () => {
    await seed('retreats', [retreatToRow(finishedGiaoDoan())] as never)
    await completed('CN-002', {
      data: snapshot('CN-002', { dienThoai: PHONE, cccd: CCCD, ngaySinh: DOB }),
    })

    const result = await callData('certificates/lookup', { number: 'CN-002' }, anon)

    const text = JSON.stringify(result)
    for (const secret of [PHONE, CCCD, DOB, 'dienThoai', 'cccd', 'ngaySinh', 'memberId', 'Nguyễn Văn A']) {
      expect(text).not.toContain(secret)
    }
  })

  it('answers found:false for an unknown number', async () => {
    expect(await callData('certificates/lookup', { number: 'CN-404' }, anon)).toEqual({ found: false })
  })

  it('answers found:false for a row without a readable snapshot', async () => {
    await seed('retreats', [retreatToRow(finishedGiaoDoan())] as never)
    await completed('CN-003', { data: { retreatId: GD } })

    expect(await callData('certificates/lookup', { number: 'CN-003' }, anon)).toEqual({ found: false })
  })

  it('looks up by the primary key', async () => {
    const plans = await queryPlansOf('certificates/lookup', { number: 'CN-001' }, anon)

    expect(plans).toHaveLength(1)
    expect(fullTableScans(plans)).toEqual([])
    expect(plans[0]?.join('\n')).toMatch(/SEARCH retreat_certificates USING (INDEX|PRIMARY KEY|COVERING INDEX)/)
  })
})

describe('certificates/list', () => {
  it('lists the retreat certificates by number with the parsed snapshot for the organizer', async () => {
    await seed('retreats', [retreatToRow(finishedGiaoDoan()), retreatToRow(finishedHePhai())] as never)
    const b = await completed('CN-B')
    const a = await completed('CN-A')
    await completed('CN-HP', { retreatId: HP, data: snapshot('CN-HP', { retreatId: HP }) })

    const { items } = await callData<{ items: RetreatCertificateRecord[] }>(
      'certificates/list',
      { retreatId: GD },
      gdAdmin,
    )

    expect(items.map((item) => item.number)).toEqual(['CN-A', 'CN-B'])
    expect(items[0]).toMatchObject({
      retreatId: GD,
      registrationId: a.registrationId,
      memberId: a.member.id,
      issuedAt: NOW,
      data: { certificateNumber: 'CN-A', phapDanh: 'Minh Tâm' },
    })
    expect(items[1]?.registrationId).toBe(b.registrationId)

    const asHePhai = await callData<{ items: RetreatCertificateRecord[] }>(
      'certificates/list',
      { retreatId: GD },
      hePhaiAdmin,
    )
    expect(asHePhai.items).toHaveLength(2)
  })

  it('returns an empty list for a retreat without certificates', async () => {
    await seed('retreats', [retreatToRow(finishedGiaoDoan())] as never)

    expect(await callData('certificates/list', { retreatId: GD }, gdAdmin)).toEqual({ items: [] })
  })

  it('refuses everyone but the organizer', async () => {
    await seed('retreats', [retreatToRow(finishedGiaoDoan()), retreatToRow(finishedHePhai())] as never)
    await completed('CN-001')

    for (const caller of [gdIiAdmin, anon, kiemSoat, signedIn('plain')]) {
      await expectDomainError(callData('certificates/list', { retreatId: GD }, caller), 'FORBIDDEN')
    }
    await expectDomainError(callData('certificates/list', { retreatId: HP }, gdAdmin), 'FORBIDDEN')
  })

  it('answers NOT_FOUND for an unknown retreat', async () => {
    await expectDomainError(callData('certificates/list', { retreatId: 'nope' }, hePhaiAdmin), 'NOT_FOUND')
  })

  it('reads the retreat index (no full table scan)', async () => {
    await seed('retreats', [retreatToRow(finishedGiaoDoan())] as never)
    await completed('CN-001')

    const plans = await queryPlansOf('certificates/list', { retreatId: GD }, gdAdmin)

    expect(fullTableScans(plans)).toEqual([])
    expect(plans.flat().join('\n')).toContain('retreat_certificates_retreat')
  })
})

describe('my-retreats/certificate', () => {
  async function sessionFor(person: Member): Promise<string> {
    const { sessionToken } = await callData<{ sessionToken: string }>(
      'member-session/verify',
      { phone: PHONE, cccd: CCCD, ngaySinh: DOB },
      null,
      NOW,
    )
    expect(person.cccd).toBe(CCCD)
    return sessionToken
  }

  const signInMember = { orgUnitId: 'gd-i', cccd: CCCD, dienThoai: PHONE, ngaySinh: DOB, status: 'locked' } as const

  it('returns the member own certificate with the full snapshot', async () => {
    await seed('retreats', [retreatToRow(finishedGiaoDoan())] as never)
    const own = await completed('CN-OWN', { member: signInMember })
    const sessionToken = await sessionFor(own.member)

    const result = await callData<RetreatCertificateRecord>(
      'my-retreats/certificate',
      { sessionToken, registrationId: own.registrationId },
      null,
      NOW,
    )

    expect(result).toMatchObject({
      number: 'CN-OWN',
      registrationId: own.registrationId,
      data: { certificateNumber: 'CN-OWN', signatureImagePath: 'retreats/r-gd-cert/signature-aaaaaaaaaaaa.jpg' },
    })
  })

  it("refuses another member's registration", async () => {
    await seed('retreats', [retreatToRow(finishedGiaoDoan())] as never)
    const own = await completed('CN-OWN', { member: signInMember })
    const other = await completed('CN-OTHER')
    const sessionToken = await sessionFor(own.member)

    await expectDomainError(
      callData('my-retreats/certificate', { sessionToken, registrationId: other.registrationId }, null, NOW),
      'FORBIDDEN',
    )
  })

  it('answers NOT_FOUND when the registration has no certificate', async () => {
    await seed('retreats', [retreatToRow(finishedGiaoDoan())] as never)
    const own = await completed('CN-OWN', { member: signInMember })
    await env.DB.prepare('DELETE FROM retreat_certificates').run()
    const sessionToken = await sessionFor(own.member)

    await expectDomainError(
      callData('my-retreats/certificate', { sessionToken, registrationId: own.registrationId }, null, NOW),
      'NOT_FOUND',
    )
  })

  it('requires a member session', async () => {
    await expectDomainError(
      callData('my-retreats/certificate', { sessionToken: 'missing', registrationId: 'x' }, null, NOW),
      'UNAUTHORIZED',
    )
  })

  it('reads by the unique registration index (no full table scan)', async () => {
    await seed('retreats', [retreatToRow(finishedGiaoDoan())] as never)
    const own = await completed('CN-OWN', { member: signInMember })
    const sessionToken = await sessionFor(own.member)

    const plans = await queryPlansOf(
      'my-retreats/certificate',
      { sessionToken, registrationId: own.registrationId },
      null,
      NOW,
    )

    expect(fullTableScans(plans)).toEqual([])
  })
})
