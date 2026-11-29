import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  anon,
  gdAdmin,
  hePhaiAdmin,
  hePhaiRetreatDraft,
  kiemSoat,
  registrationDraft,
  retreatDraft,
  secretary,
} from '#/domain/authz/testFixtures'
import { DEFAULT_RETREAT_CERTIFICATE, DEFAULT_RETREAT_DOI_TUONG, type Retreat } from '#/domain/retreat'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type { RetreatSession } from '#/domain/retreatSession'
import { buildQuickSessions } from '#/domain/retreatSessionSchedule'
import type { RetreatAdminListItem } from '#/repositories/adminListTypes'
import type { RetreatStaffMember } from '#/repositories/retreatRepo'
import { registrationToRow } from '../rows/registration'
import { retreatToRow } from '../rows/retreat'
import { clearData, insertStatement } from '../test/db'
import {
  NOW,
  callData,
  expectDomainError,
  fileCalls,
  fullTableScans,
  missingFiles,
  queryPlansOf,
} from '../test/callData'

type Page = { items: RetreatAdminListItem[]; nextCursor: string | null }

async function seedRetreats(...retreats: Retreat[]): Promise<void> {
  await env.DB.batch(retreats.map((retreat) => insertStatement('retreats', retreatToRow(retreat))))
}

async function seedRegistrations(...registrations: RetreatRegistration[]): Promise<void> {
  await env.DB.batch(
    registrations.map((registration) => insertStatement('retreat_registrations', registrationToRow(registration))),
  )
}

async function seedAttendance(sessionId: string, retreatId = 'r1'): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO retreat_attendance (id, retreat_id, session_id, registration_id, present, method, recorded_by, recorded_at)
     VALUES (?, ?, ?, 'reg-1', 1, 'qr', 'staff', ?)`,
  )
    .bind(`att-${sessionId}`, retreatId, sessionId, NOW)
    .run()
}

async function versionOf(id: string): Promise<number | null> {
  return env.DB.prepare('SELECT version FROM retreats WHERE id = ?').bind(id).first<number>('version')
}

const FIELDS = {
  name: 'Khóa tu hè',
  diaDiem: 'TX Trung Tâm',
  noiDung: 'Thiền',
  loai: 'khac',
  doiTuong: { ...DEFAULT_RETREAT_DOI_TUONG, ghiChu: 'Tăng ni' },
  thoiGianBatDau: '2026-08-01T00:00:00.000Z',
  thoiGianKetThuc: '2026-08-07T00:00:00.000Z',
  dangKyMoTu: '2026-07-01T00:00:00.000Z',
  dangKyDongLuc: '2026-07-20T00:00:00.000Z',
  extraFields: [{ key: 'size_ao', label: 'Cỡ áo', kind: 'short_text', required: true }],
  quyenDangKy: 'both',
  participatingOrgUnitIds: 'all',
  certificate: { ...DEFAULT_RETREAT_CERTIFICATE },
}

beforeEach(async () => {
  await clearData()
  fileCalls.length = 0
  missingFiles.clear()
})

const SIGNATURE = 'retreats/r1/signature-aaaaaaaaaaaa.jpg'
const SIGNATURE_2 = 'retreats/r1/signature-bbbbbbbbbbbb.jpg'
const SEAL = 'retreats/r1/seal-cccccccccccc.jpg'
const withImages = (signatureImagePath: string | null, sealImagePath: string | null) => ({
  ...FIELDS,
  certificate: { ...DEFAULT_RETREAT_CERTIFICATE, signatureImagePath, sealImagePath },
})

describe('retreats/create', () => {
  const body = { orgUnitId: 'gd-i', fields: FIELDS }

  it('creates a draft whose creator is the caller', async () => {
    const retreat = await callData<Retreat>('retreats/create', body, gdAdmin)
    expect(retreat).toMatchObject({
      ...FIELDS,
      type: 'giao_doan',
      orgUnitId: 'gd-i',
      status: 'draft',
      createdBy: 'gd-admin',
      createdAt: NOW,
      updatedAt: NOW,
    })
    expect(retreat).toMatchObject({ finalizedAt: null, finishedAt: null })
    expect(retreat.code).toMatch(/^[0-9a-f]{6}$/)
    expect(await callData('retreats/get', { id: retreat.id })).toEqual(retreat)
    expect(await versionOf(retreat.id)).toBe(1)
  })

  it('maps the legacy doiTuongThamDu and defaults the lifecycle fields', async () => {
    const { loai, doiTuong, participatingOrgUnitIds, certificate, ...legacyBase } = FIELDS
    const retreat = await callData<Retreat>(
      'retreats/create',
      {
        ...body,
        fields: {
          ...legacyBase,
          doiTuongThamDu: 'Tăng ni',
          extraFields: [{ key: 'size_ao', label: 'Cỡ áo', required: true }],
        },
      },
      gdAdmin,
    )
    expect(retreat).toMatchObject({
      loai: 'khac',
      doiTuong: { ...DEFAULT_RETREAT_DOI_TUONG, ghiChu: 'Tăng ni' },
      participatingOrgUnitIds: 'all',
      certificate: DEFAULT_RETREAT_CERTIFICATE,
      extraFields: [{ key: 'size_ao', label: 'Cỡ áo', kind: 'short_text', required: true }],
    })
  })

  it('ignores a createdBy or status in the body', async () => {
    const retreat = await callData<Retreat>(
      'retreats/create',
      { ...body, createdBy: 'someone', status: 'open', fields: { ...FIELDS, status: 'open', createdBy: 'x' } },
      hePhaiAdmin,
    )
    expect(retreat).toMatchObject({ status: 'draft', createdBy: 'hp-admin' })
  })

  it('lets hệ phái admin and secretary create in any org unit', async () => {
    for (const caller of [hePhaiAdmin, secretary]) {
      const retreat = await callData<Retreat>('retreats/create', { ...body, orgUnitId: 'gd-ii' }, caller)
      expect(retreat.orgUnitId).toBe('gd-ii')
    }
  })

  it('refuses a giáo đoàn admin creating in another org unit', async () => {
    await expectDomainError(callData('retreats/create', { ...body, orgUnitId: 'gd-ii' }, gdAdmin), 'FORBIDDEN')
  })

  it('lets hệ phái create a hệ phái retreat without an org unit (AC1)', async () => {
    for (const caller of [hePhaiAdmin, secretary]) {
      const retreat = await callData<Retreat>(
        'retreats/create',
        { type: 'he_phai', orgUnitId: null, fields: FIELDS },
        caller,
      )
      expect(retreat).toMatchObject({ type: 'he_phai', orgUnitId: null, status: 'draft' })
      expect(await callData('retreats/get', { id: retreat.id })).toEqual(retreat)
    }
    const giaoDoan = await callData<Retreat>('retreats/create', { ...body, type: 'giao_doan' }, hePhaiAdmin)
    expect(giaoDoan).toMatchObject({ type: 'giao_doan', orgUnitId: 'gd-i' })
  })

  it('refuses a giáo đoàn admin creating a hệ phái retreat (AC1)', async () => {
    await expectDomainError(
      callData('retreats/create', { type: 'he_phai', fields: FIELDS }, gdAdmin),
      'FORBIDDEN',
    )
  })

  it.each([
    ['a hệ phái retreat with an org unit', { type: 'he_phai', orgUnitId: 'gd-i', fields: FIELDS }],
    ['a giáo đoàn retreat without an org unit', { type: 'giao_doan', orgUnitId: null, fields: FIELDS }],
    ['an unknown type', { type: 'x', orgUnitId: 'gd-i', fields: FIELDS }],
  ])('rejects %s', async (_, invalid) => {
    await expectDomainError(callData('retreats/create', invalid, hePhaiAdmin), 'INVALID_INPUT')
  })

  it.each([
    ['an empty name', { ...FIELDS, name: '  ' }],
    ['an end before the start', { ...FIELDS, thoiGianKetThuc: '2026-07-30T00:00:00.000Z' }],
    ['a registration close before its open', { ...FIELDS, dangKyDongLuc: '2026-06-30T00:00:00.000Z' }],
    [
      'a single choice with fewer than 2 options',
      { ...FIELDS, extraFields: [{ key: 'f1', label: 'Chọn', kind: 'single_choice', required: true, options: ['A'] }] },
    ],
    [
      'duplicate extra field keys',
      {
        ...FIELDS,
        extraFields: [
          { key: 'f1', label: 'A', kind: 'short_text', required: true },
          { key: 'f1', label: 'B', kind: 'short_text', required: false },
        ],
      },
    ],
    ['a certificate without sessions', { ...FIELDS, certificate: { ...DEFAULT_RETREAT_CERTIFICATE, enabled: true } }],
  ])('rejects %s (AC2, AC3, AC5)', async (_, fields) => {
    await expectDomainError(callData('retreats/create', { ...body, fields }, gdAdmin), 'INVALID_INPUT')
  })

  it('accepts a single choice with 2 options (AC3)', async () => {
    const extraFields = [{ key: 'f1', label: 'Chọn', kind: 'single_choice', required: true, options: ['A', 'B'] }]
    const retreat = await callData<Retreat>('retreats/create', { ...body, fields: { ...FIELDS, extraFields } }, gdAdmin)
    expect(retreat.extraFields).toEqual(extraFields)
  })

  it.each([
    ['anon', anon],
    ['kiểm soát', kiemSoat],
  ])('refuses %s', async (_, caller) => {
    await expectDomainError(callData('retreats/create', body, caller), 'FORBIDDEN')
  })

  it.each([
    ['a missing orgUnitId', { fields: FIELDS }],
    ['a missing name', { ...body, fields: { ...FIELDS, name: undefined } }],
    ['a bad quyenDangKy', { ...body, fields: { ...FIELDS, quyenDangKy: 'x' } }],
    ['bad extraFields', { ...body, fields: { ...FIELDS, extraFields: [{ key: 'a' }] } }],
    ['extraFields not a list', { ...body, fields: { ...FIELDS, extraFields: 'a' } }],
    ['no fields', { orgUnitId: 'gd-i' }],
  ])('rejects %s', async (_, invalid) => {
    await expectDomainError(callData('retreats/create', invalid, gdAdmin), 'INVALID_INPUT')
  })
})

describe('retreats/get', () => {
  it('is public and returns null when missing', async () => {
    await seedRetreats(retreatDraft())
    expect(await callData<Retreat>('retreats/get', { id: 'r1' }, anon)).toMatchObject({ id: 'r1', name: 'Khoa' })
    expect(await callData('retreats/get', { id: 'nope' }, anon)).toBeNull()
  })

  it('rejects a missing id', async () => {
    await expectDomainError(callData('retreats/get', {}), 'INVALID_INPUT')
  })
})

describe('retreats/update', () => {
  it('updates the fields, keeps the status and bumps the version', async () => {
    await seedRetreats(retreatDraft({ status: 'open' }))
    const updated = await callData<Retreat>(
      'retreats/update',
      { id: 'r1', fields: { ...FIELDS, name: 'Tên mới' }, orgUnitId: 'gd-ii', status: 'closed' },
      gdAdmin,
    )
    expect(updated).toMatchObject({
      name: 'Tên mới',
      status: 'open',
      orgUnitId: 'gd-i',
      createdBy: 'gd-admin',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: NOW,
    })
    expect(await versionOf('r1')).toBe(2)
    await callData('retreats/update', { id: 'r1', fields: FIELDS }, gdAdmin)
    expect(await versionOf('r1')).toBe(3)
  })

  it('deletes a replaced signature or seal image and keeps the ones still referenced', async () => {
    await seedRetreats(
      retreatDraft({
        certificate: { ...DEFAULT_RETREAT_CERTIFICATE, signatureImagePath: SIGNATURE, sealImagePath: SEAL },
      }),
    )

    await callData('retreats/update', { id: 'r1', fields: withImages(SIGNATURE_2, SEAL) }, gdAdmin)

    expect(fileCalls).toEqual([{ action: 'delete', paths: [SIGNATURE] }])

    fileCalls.length = 0
    await callData('retreats/update', { id: 'r1', fields: withImages(SIGNATURE_2, null) }, gdAdmin)

    expect(fileCalls).toEqual([{ action: 'delete', paths: [SEAL] }])
  })

  it('refuses an image path of another retreat or one that was never uploaded', async () => {
    await seedRetreats(retreatDraft())

    await expectDomainError(
      callData('retreats/update', { id: 'r1', fields: withImages('retreats/other/signature-aaaaaaaaaaaa.jpg', null) }, gdAdmin),
      'INVALID_INPUT',
    )
    missingFiles.add(SIGNATURE)
    await expectDomainError(
      callData('retreats/update', { id: 'r1', fields: withImages(SIGNATURE, null) }, gdAdmin),
      'INVALID_INPUT',
    )
    expect(fileCalls).toEqual([])
  })

  it('does not delete files when only the status changes', async () => {
    await seedRetreats(
      retreatDraft({ certificate: { ...DEFAULT_RETREAT_CERTIFICATE, signatureImagePath: SIGNATURE } }),
    )

    await callData('retreats/set-status', { id: 'r1', status: 'open' }, gdAdmin)

    expect(fileCalls).toEqual([])
  })

  it('refuses a giáo đoàn admin of another org unit', async () => {
    await seedRetreats(retreatDraft({ orgUnitId: 'gd-ii' }))
    await expectDomainError(callData('retreats/update', { id: 'r1', fields: FIELDS }, gdAdmin), 'FORBIDDEN')
    expect(await versionOf('r1')).toBe(1)
  })

  it.each([
    ['anon', anon],
    ['kiểm soát', kiemSoat],
  ])('refuses %s', async (_, caller) => {
    await seedRetreats(retreatDraft())
    await expectDomainError(callData('retreats/update', { id: 'r1', fields: FIELDS }, caller), 'FORBIDDEN')
  })

  it('is NOT_FOUND for a missing retreat', async () => {
    await expectDomainError(callData('retreats/update', { id: 'nope', fields: FIELDS }, gdAdmin), 'NOT_FOUND')
  })

  it('rejects an invalid body', async () => {
    await seedRetreats(retreatDraft())
    await expectDomainError(
      callData('retreats/update', { id: 'r1', fields: { ...FIELDS, dangKyMoTu: 5 } }, gdAdmin),
      'INVALID_INPUT',
    )
  })

  it('rejects dates out of order (AC2)', async () => {
    await seedRetreats(retreatDraft())
    await expectDomainError(
      callData('retreats/update', { id: 'r1', fields: { ...FIELDS, thoiGianKetThuc: '2026-07-01T00:00:00.000Z' } }, gdAdmin),
      'INVALID_INPUT',
    )
  })

  describe('extra fields with answers (AC3, R5)', () => {
    const sizeAo = FIELDS.extraFields[0]!
    const ghiChu = { key: 'ghi_chu', label: 'Ghi chú', kind: 'paragraph', required: false }

    beforeEach(async () => {
      await seedRetreats(retreatDraft({ status: 'open', extraFields: [sizeAo, ghiChu] as Retreat['extraFields'] }))
      await seedRegistrations(
        registrationDraft({ id: 'reg-1', retreatId: 'r1', extraAnswers: { size_ao: 'M', ghi_chu: ' ' } }),
      )
    })

    it('keeps an answered field from being removed or changing kind', async () => {
      await expectDomainError(
        callData('retreats/update', { id: 'r1', fields: { ...FIELDS, extraFields: [ghiChu] } }, gdAdmin),
        'INVALID_INPUT',
      )
      await expectDomainError(
        callData(
          'retreats/update',
          { id: 'r1', fields: { ...FIELDS, extraFields: [{ ...sizeAo, kind: 'number' }, ghiChu] } },
          gdAdmin,
        ),
        'INVALID_INPUT',
      )
      expect(await versionOf('r1')).toBe(1)
    })

    it('lets an answered field change label and required, and an unanswered one go', async () => {
      const extraFields = [{ ...sizeAo, label: 'Cỡ áo (S/M/L)', required: false }]
      const updated = await callData<Retreat>('retreats/update', { id: 'r1', fields: { ...FIELDS, extraFields } }, gdAdmin)
      expect(updated.extraFields).toEqual(extraFields)
    })
  })

  describe('certificate (AC5)', () => {
    const withCertificate = { ...FIELDS, certificate: { ...DEFAULT_RETREAT_CERTIFICATE, enabled: true } }

    it('needs at least one session', async () => {
      await seedRetreats(retreatDraft())
      await expectDomainError(callData('retreats/update', { id: 'r1', fields: withCertificate }, gdAdmin), 'INVALID_INPUT')
    })

    it('is accepted once the retreat has sessions', async () => {
      await seedRetreats(retreatDraft())
      await callData(
        'retreat-sessions/save',
        { retreatId: 'r1', sessions: [{ date: '2026-08-01', buoi: 'sang', startTime: '07:00', endTime: '11:00' }] },
        gdAdmin,
      )
      const updated = await callData<Retreat>('retreats/update', { id: 'r1', fields: withCertificate }, gdAdmin)
      expect(updated.certificate.enabled).toBe(true)
    })
  })

  it('opens and updates a legacy giáo đoàn retreat (AC6)', async () => {
    await env.DB.prepare(
      `INSERT INTO retreats (id, type, org_unit_id, loai, code, status, start_date, end_date, created_by, created_at, updated_at, data)
       VALUES ('legacy', 'giao_doan', 'gd-i', 'khac', 'leg001', 'draft', '2026-08-01', '2026-08-07', 'gd-admin', ?, ?, ?)`,
    )
      .bind(
        '2026-01-01T00:00:00.000Z',
        '2026-01-01T00:00:00.000Z',
        JSON.stringify({
          name: 'Khóa tu cũ',
          diaDiem: 'TX',
          noiDung: '',
          doiTuongThamDu: 'Tăng ni',
          thoiGianBatDau: '2026-08-01T00:00:00.000Z',
          thoiGianKetThuc: '2026-08-07T00:00:00.000Z',
          dangKyMoTu: '2026-07-01T00:00:00.000Z',
          dangKyDongLuc: '2026-07-20T00:00:00.000Z',
          extraFields: [{ key: 'size_ao', label: 'Cỡ áo', required: true }],
          quyenDangKy: 'both',
        }),
      )
      .run()
    expect(await callData<Retreat>('retreats/set-status', { id: 'legacy', status: 'open' }, gdAdmin)).toMatchObject({
      status: 'open',
      loai: 'khac',
    })
    const updated = await callData<Retreat>('retreats/update', { id: 'legacy', fields: FIELDS }, gdAdmin)
    expect(updated).toMatchObject({ type: 'giao_doan', orgUnitId: 'gd-i', status: 'open', name: FIELDS.name })
  })

  it('lets hệ phái manage a hệ phái retreat, but not a giáo đoàn admin', async () => {
    await seedRetreats(hePhaiRetreatDraft())
    await expectDomainError(callData('retreats/update', { id: 'r-hp', fields: FIELDS }, gdAdmin), 'FORBIDDEN')
    await expectDomainError(callData('retreats/set-status', { id: 'r-hp', status: 'open' }, gdAdmin), 'FORBIDDEN')
    await expectDomainError(callData('retreats/delete', { id: 'r-hp' }, gdAdmin), 'FORBIDDEN')
    expect(await callData<Retreat>('retreats/update', { id: 'r-hp', fields: FIELDS }, secretary)).toMatchObject({
      type: 'he_phai',
      orgUnitId: null,
    })
    expect(await callData<Retreat>('retreats/set-status', { id: 'r-hp', status: 'open' }, hePhaiAdmin)).toMatchObject({
      status: 'open',
    })
    await seedRetreats(hePhaiRetreatDraft({ id: 'r-hp2', code: 'c-hp2' }))
    await callData('retreats/delete', { id: 'r-hp2' }, hePhaiAdmin)
    expect(await callData('retreats/get', { id: 'r-hp2' })).toBeNull()
  })
})

describe('retreats/set-status', () => {
  it.each([
    ['draft', 'open'],
    ['open', 'closed'],
    ['closed', 'open'],
  ] as const)('moves %s to %s', async (from, to) => {
    await seedRetreats(retreatDraft({ status: from }))
    const retreat = await callData<Retreat>('retreats/set-status', { id: 'r1', status: to }, gdAdmin)
    expect(retreat).toMatchObject({ status: to, updatedAt: NOW })
    expect(await versionOf('r1')).toBe(2)
  })

  it.each([
    ['draft', 'closed'],
    ['open', 'draft'],
    ['closed', 'draft'],
  ] as const)('refuses %s to %s', async (from, to) => {
    await seedRetreats(retreatDraft({ status: from }))
    await expectDomainError(callData('retreats/set-status', { id: 'r1', status: to }, gdAdmin), 'FORBIDDEN')
    expect(await versionOf('r1')).toBe(1)
  })

  it('refuses a giáo đoàn admin of another org unit, anon and kiểm soát', async () => {
    await seedRetreats(retreatDraft({ orgUnitId: 'gd-ii' }))
    for (const caller of [gdAdmin, anon, kiemSoat]) {
      await expectDomainError(callData('retreats/set-status', { id: 'r1', status: 'open' }, caller), 'FORBIDDEN')
    }
  })

  it('is NOT_FOUND for a missing retreat and rejects an unknown status', async () => {
    await expectDomainError(callData('retreats/set-status', { id: 'nope', status: 'open' }, gdAdmin), 'NOT_FOUND')
    await expectDomainError(callData('retreats/set-status', { id: 'r1', status: 'x' }, gdAdmin), 'INVALID_INPUT')
  })
})

describe('retreats/delete', () => {
  it('deletes a draft', async () => {
    await seedRetreats(retreatDraft())
    await callData('retreats/delete', { id: 'r1' }, gdAdmin)
    expect(await callData('retreats/get', { id: 'r1' })).toBeNull()
  })

  it.each(['open', 'closed'] as const)('refuses a %s retreat', async (status) => {
    await seedRetreats(retreatDraft({ status }))
    await expectDomainError(callData('retreats/delete', { id: 'r1' }, gdAdmin), 'FORBIDDEN')
    expect(await versionOf('r1')).toBe(1)
  })

  it('deletes the certificate images of a deleted draft', async () => {
    await seedRetreats(
      retreatDraft({
        certificate: { ...DEFAULT_RETREAT_CERTIFICATE, signatureImagePath: SIGNATURE, sealImagePath: SEAL },
      }),
    )
    await callData('retreats/delete', { id: 'r1' }, gdAdmin)
    expect(fileCalls).toEqual([{ action: 'delete', paths: [SIGNATURE, SEAL] }])
  })

  it('refuses other org units, anon and kiểm soát', async () => {
    await seedRetreats(retreatDraft({ orgUnitId: 'gd-ii' }))
    for (const caller of [gdAdmin, anon, kiemSoat]) {
      await expectDomainError(callData('retreats/delete', { id: 'r1' }, caller), 'FORBIDDEN')
    }
    await seedRetreats(retreatDraft({ id: 'r2', code: 'c-r2' }))
    for (const caller of [anon, kiemSoat]) {
      await expectDomainError(callData('retreats/delete', { id: 'r2' }, caller), 'FORBIDDEN')
    }
  })

  it('is a no-op for a missing retreat', async () => {
    expect(await callData('retreats/delete', { id: 'nope' }, gdAdmin)).toEqual({ ok: true })
  })

  it('rejects a missing id', async () => {
    await expectDomainError(callData('retreats/delete', {}, gdAdmin), 'INVALID_INPUT')
  })
})

describe('retreats/delete-many', () => {
  it('deletes several drafts and their certificate images', async () => {
    await seedRetreats(
      retreatDraft({
        certificate: { ...DEFAULT_RETREAT_CERTIFICATE, signatureImagePath: SIGNATURE },
      }),
      retreatDraft({ id: 'r2', code: 'c-r2' }),
    )
    await callData('retreats/delete-many', { ids: ['r1', 'r2'] }, gdAdmin)
    expect(await callData('retreats/get', { id: 'r1' })).toBeNull()
    expect(await callData('retreats/get', { id: 'r2' })).toBeNull()
    expect(fileCalls).toEqual([{ action: 'delete', paths: [SIGNATURE] }])
  })

  it('deletes nothing when one retreat is not a draft or is in another org unit', async () => {
    await seedRetreats(
      retreatDraft(),
      retreatDraft({ id: 'r2', code: 'c-r2', status: 'open' }),
      retreatDraft({ id: 'r3', code: 'c-r3', orgUnitId: 'gd-ii' }),
    )
    await expectDomainError(callData('retreats/delete-many', { ids: ['r1', 'r2'] }, gdAdmin), 'FORBIDDEN')
    await expectDomainError(callData('retreats/delete-many', { ids: ['r1', 'r3'] }, gdAdmin), 'FORBIDDEN')
    expect(await versionOf('r1')).toBe(1)
  })

  it('refuses anon and kiểm soát, and rejects a missing ids list', async () => {
    await seedRetreats(retreatDraft())
    for (const caller of [anon, kiemSoat]) {
      await expectDomainError(callData('retreats/delete-many', { ids: ['r1'] }, caller), 'FORBIDDEN')
    }
    await expectDomainError(callData('retreats/delete-many', {}, gdAdmin), 'INVALID_INPUT')
  })
})

describe('retreats/list', () => {
  const day = (n: number) => `2026-08-0${n}T00:00:00.000Z`

  async function seedSix(): Promise<void> {
    await seedRetreats(
      retreatDraft({ id: 'a', code: 'c-a', thoiGianBatDau: day(1) }),
      retreatDraft({ id: 'b', code: 'c-b', thoiGianBatDau: day(2), status: 'open' }),
      retreatDraft({ id: 'c', code: 'c-c', thoiGianBatDau: day(3), orgUnitId: 'gd-ii' }),
      retreatDraft({ id: 'd', code: 'c-d', thoiGianBatDau: day(4), orgUnitId: 'gd-ii', status: 'open', loai: 'gioi_dinh' }),
      retreatDraft({ id: 'e', code: 'c-e', thoiGianBatDau: day(5) }),
      hePhaiRetreatDraft({ id: 'hp', code: 'c-hp', thoiGianBatDau: day(6), status: 'open' }),
    )
  }

  const ids = async (body: Record<string, unknown>, caller = hePhaiAdmin) =>
    (await callData<Page>('retreats/list', body, caller)).items.map((retreat) => retreat.id)

  it('lists by start date, newest first, and filters by type, org unit, loai and status', async () => {
    await seedSix()
    expect(await ids({})).toEqual(['hp', 'e', 'd', 'c', 'b', 'a'])
    expect(await ids({}, secretary)).toEqual(['hp', 'e', 'd', 'c', 'b', 'a'])
    expect(await ids({ type: 'he_phai' })).toEqual(['hp'])
    expect(await ids({ type: 'giao_doan', orgUnitId: 'gd-ii' })).toEqual(['d', 'c'])
    expect(await ids({ orgUnitId: 'gd-ii' })).toEqual(['d', 'c'])
    expect(await ids({ loai: 'gioi_dinh' })).toEqual(['d'])
    expect(await ids({ status: 'open' })).toEqual(['hp', 'd', 'b'])
    expect(await ids({ orgUnitId: 'gd-i', status: 'open' })).toEqual(['b'])
  })

  it('shows a giáo đoàn admin their own retreats and every hệ phái one', async () => {
    await seedSix()
    expect(await ids({}, gdAdmin)).toEqual(['hp', 'e', 'b', 'a'])
    expect(await ids({ orgUnitId: 'gd-i' }, gdAdmin)).toEqual(['hp', 'e', 'b', 'a'])
    expect(await ids({ type: 'he_phai' }, gdAdmin)).toEqual(['hp'])
    expect(await ids({ type: 'giao_doan' }, gdAdmin)).toEqual(['e', 'b', 'a'])
    expect(await ids({ status: 'open' }, gdAdmin)).toEqual(['hp', 'b'])
  })

  it('refuses a giáo đoàn admin asking for another org unit, anon and kiểm soát', async () => {
    await seedSix()
    await expectDomainError(callData('retreats/list', { orgUnitId: 'gd-ii' }, gdAdmin), 'FORBIDDEN')
    await expectDomainError(callData('retreats/list', { type: 'he_phai', orgUnitId: 'gd-i' }, gdAdmin), 'FORBIDDEN')
    await expectDomainError(callData('retreats/list', {}, anon), 'FORBIDDEN')
    await expectDomainError(callData('retreats/list', { orgUnitId: 'gd-i' }, kiemSoat), 'FORBIDDEN')
  })

  it('counts non-cancelled registrations, and the own org unit’s on hệ phái rows for a giáo đoàn admin', async () => {
    await seedSix()
    await seedRegistrations(
      registrationDraft({ id: 'hp-1', retreatId: 'hp', memberId: 'm1', orgUnitId: 'gd-i' }),
      registrationDraft({ id: 'hp-2', retreatId: 'hp', memberId: 'm2', orgUnitId: 'gd-i', status: 'approved' }),
      registrationDraft({ id: 'hp-3', retreatId: 'hp', memberId: 'm3', orgUnitId: 'gd-ii', status: 'approved' }),
      registrationDraft({ id: 'hp-4', retreatId: 'hp', memberId: 'm4', orgUnitId: 'gd-i', status: 'cancelled' }),
      registrationDraft({ id: 'b-1', retreatId: 'b', memberId: 'm1', orgUnitId: 'gd-i' }),
    )
    const byId = async (caller = hePhaiAdmin) =>
      new Map((await callData<Page>('retreats/list', {}, caller)).items.map((item) => [item.id, item]))

    const forHePhai = await byId()
    expect(forHePhai.get('hp')).toMatchObject({ registrationCount: 3 })
    expect(forHePhai.get('hp')).not.toHaveProperty('myOrgRegistrationCount')
    expect(forHePhai.get('a')).toMatchObject({ registrationCount: 0 })

    const forGiaoDoan = await byId(gdAdmin)
    expect(forGiaoDoan.get('hp')).toMatchObject({ registrationCount: 3, myOrgRegistrationCount: 2 })
    expect(forGiaoDoan.get('b')).toMatchObject({ registrationCount: 1 })
    expect(forGiaoDoan.get('b')).not.toHaveProperty('myOrgRegistrationCount')
  })

  it('pages with a stable cursor while rows are added', async () => {
    await seedSix()
    const first = await callData<Page>('retreats/list', { limit: 2 }, hePhaiAdmin)
    expect(first.items.map((retreat) => retreat.id)).toEqual(['hp', 'e'])
    expect(first.nextCursor).not.toBeNull()
    await seedRetreats(retreatDraft({ id: 'new', code: 'c-new', thoiGianBatDau: day(9) }))
    const second = await callData<Page>('retreats/list', { limit: 2, cursor: first.nextCursor }, hePhaiAdmin)
    expect(second.items.map((retreat) => retreat.id)).toEqual(['d', 'c'])
    const third = await callData<Page>('retreats/list', { limit: 3, cursor: second.nextCursor }, hePhaiAdmin)
    expect(third.items.map((retreat) => retreat.id)).toEqual(['b', 'a'])
    expect(third.nextCursor).toBeNull()
  })

  it('rejects an invalid limit, type, loai, status or cursor', async () => {
    await expectDomainError(callData('retreats/list', { limit: 0 }, hePhaiAdmin), 'INVALID_INPUT')
    await expectDomainError(callData('retreats/list', { limit: 1000 }, hePhaiAdmin), 'INVALID_INPUT')
    await expectDomainError(callData('retreats/list', { type: 'x' }, hePhaiAdmin), 'INVALID_INPUT')
    await expectDomainError(callData('retreats/list', { loai: 'x' }, hePhaiAdmin), 'INVALID_INPUT')
    await expectDomainError(callData('retreats/list', { status: 'x' }, hePhaiAdmin), 'INVALID_INPUT')
    await expectDomainError(callData('retreats/list', { cursor: 'not-a-cursor' }, hePhaiAdmin), 'INVALID_INPUT')
  })

  it.each([
    ['unfiltered', {}, hePhaiAdmin],
    ['by type', { type: 'he_phai' }, hePhaiAdmin],
    ['by org unit', { orgUnitId: 'gd-i' }, hePhaiAdmin],
    ['by loai', { loai: 'gioi_dinh' }, hePhaiAdmin],
    ['by status', { status: 'open' }, hePhaiAdmin],
    ['by every filter', { type: 'giao_doan', orgUnitId: 'gd-i', loai: 'khac', status: 'open', limit: 2 }, hePhaiAdmin],
    ['for a giáo đoàn admin', {}, gdAdmin],
    ['for a giáo đoàn admin by status', { status: 'open' }, gdAdmin],
    ['for a giáo đoàn admin, hệ phái only', { type: 'he_phai' }, gdAdmin],
  ])('uses an index %s', async (_, body, caller) => {
    await seedSix()
    await seedRegistrations(registrationDraft({ id: 'hp-1', retreatId: 'hp', memberId: 'm1' }))
    const plans = await queryPlansOf('retreats/list', body, caller)
    expect(plans.length).toBe(2)
    expect(fullTableScans(plans)).toEqual([])
  })
})

describe('retreat-sessions', () => {
  const session = (date: string, buoi: string, startTime: string, endTime: string, noiDung = '') => ({
    date,
    buoi,
    startTime,
    endTime,
    noiDung,
  })

  async function save(sessions: unknown[], caller = gdAdmin, retreatId = 'r1') {
    return callData<RetreatSession[]>('retreat-sessions/save', { retreatId, sessions }, caller)
  }

  async function storedSessions(retreatId = 'r1') {
    return callData<RetreatSession[]>('retreat-sessions/list', { retreatId }, hePhaiAdmin)
  }

  it('saves the quick Sáng / Chiều / Tối schedule for every day (AC4)', async () => {
    await seedRetreats(retreatDraft())
    const quick = buildQuickSessions('2026-08-01T00:00:00.000Z', '2026-08-07T00:00:00.000Z')
    const saved = await save(quick)
    expect(saved).toHaveLength(21)
    expect(saved[0]).toMatchObject({ retreatId: 'r1', date: '2026-08-01', buoi: 'sang', startTime: '07:00' })
    expect(await storedSessions()).toEqual(saved)
    expect(await callData('retreat-sessions/list', { retreatId: 'r1' }, gdAdmin)).toEqual(saved)
  })

  it('updates kept sessions, inserts new ones and deletes the missing ones', async () => {
    await seedRetreats(retreatDraft())
    const [first, second] = await save([
      session('2026-08-01', 'sang', '07:00', '11:00'),
      session('2026-08-01', 'chieu', '14:00', '17:00'),
    ])
    const saved = await save([
      { ...first, noiDung: 'Thiền hành' },
      session('2026-08-02', 'toi', '19:00', '21:00'),
    ])
    expect(saved).toHaveLength(2)
    expect(saved[0]).toEqual({ ...first, noiDung: 'Thiền hành' })
    expect(saved.map((s) => s.id)).not.toContain(second!.id)
    expect(await storedSessions()).toEqual(saved)
  })

  it.each([
    ['overlapping sessions', [session('2026-08-01', 'sang', '07:00', '11:00'), session('2026-08-01', 'khac', '10:00', '12:00')]],
    ['a session outside the retreat dates', [session('2026-08-08', 'sang', '07:00', '11:00')]],
    ['an end before the start', [session('2026-08-01', 'sang', '11:00', '07:00')]],
    ['a bad time', [session('2026-08-01', 'sang', '7h', '11:00')]],
    ['an unknown buoi', [session('2026-08-01', 'x', '07:00', '11:00')]],
    [
      'duplicate session ids',
      [
        { ...session('2026-08-01', 'sang', '07:00', '11:00'), id: 'dup' },
        { ...session('2026-08-01', 'chieu', '14:00', '17:00'), id: 'dup' },
      ],
    ],
  ])('rejects %s (AC4)', async (_, sessions) => {
    await seedRetreats(retreatDraft())
    await expectDomainError(save(sessions), 'INVALID_INPUT')
    expect(await storedSessions()).toEqual([])
  })

  it('accepts a client-generated id as a new session insert', async () => {
    await seedRetreats(retreatDraft())
    const saved = await save([
      { ...session('2026-08-01', 'sang', '07:00', '11:00'), id: 'client-uuid-1' },
    ])
    expect(saved).toEqual([
      {
        id: 'client-uuid-1',
        retreatId: 'r1',
        date: '2026-08-01',
        buoi: 'sang',
        startTime: '07:00',
        endTime: '11:00',
        noiDung: '',
      },
    ])
  })

  it('refuses changing a past session on a finalized retreat (R5)', async () => {
    await seedRetreats(
      retreatDraft({
        status: 'finalized',
        finalizedAt: NOW,
        thoiGianBatDau: '2026-07-01T00:00:00.000Z',
        thoiGianKetThuc: '2026-08-31T00:00:00.000Z',
      }),
    )
    // Seed a past session while still draft-shaped rows are already finalized —
    // insert via SQL-less path: temporarily save as open then re-seed status.
    await env.DB.prepare(
      `UPDATE retreats SET status = 'draft', finalized_at = NULL WHERE id = 'r1'`,
    ).run()
    const [past] = await save([session('2026-07-10', 'sang', '07:00', '11:00')])
    await env.DB.prepare(
      `UPDATE retreats SET status = 'finalized', finalized_at = ?, version = version + 1 WHERE id = 'r1'`,
    )
      .bind(NOW)
      .run()
    await expectDomainError(
      save([{ ...past, endTime: '10:00' }], gdAdmin),
      'FORBIDDEN',
    )
    const future = await save(
      [past, session('2026-08-20', 'sang', '07:00', '11:00')],
      gdAdmin,
    )
    expect(future).toHaveLength(2)
    expect(future[1]).toMatchObject({ date: '2026-08-20' })
  })

  it('keeps a session that has attendance (AC4)', async () => {
    await seedRetreats(retreatDraft())
    const [first, second] = await save([
      session('2026-08-01', 'sang', '07:00', '11:00'),
      session('2026-08-01', 'chieu', '14:00', '17:00'),
    ])
    await seedAttendance(first!.id)
    await expectDomainError(save([second]), 'INVALID_INPUT')
    expect(await storedSessions()).toEqual([first, second])
    expect(await save([{ ...first, endTime: '10:30' }])).toEqual([{ ...first, endTime: '10:30' }])
  })

  it('keeps at least one session while the certificate is on (AC5)', async () => {
    await seedRetreats(retreatDraft({ certificate: { ...DEFAULT_RETREAT_CERTIFICATE, enabled: true } }))
    await save([session('2026-08-01', 'sang', '07:00', '11:00')])
    await expectDomainError(save([]), 'INVALID_INPUT')
  })

  it('lets hệ phái organize a hệ phái retreat; a giáo đoàn admin only views it', async () => {
    await seedRetreats(hePhaiRetreatDraft())
    const saved = await save([session('2026-08-01', 'sang', '07:00', '11:00')], secretary, 'r-hp')
    expect(await callData('retreat-sessions/list', { retreatId: 'r-hp' }, gdAdmin)).toEqual(saved)
    await expectDomainError(save([], gdAdmin, 'r-hp'), 'FORBIDDEN')
  })

  it('refuses other org units, anon, kiểm soát and a finished retreat', async () => {
    await seedRetreats(
      retreatDraft({ orgUnitId: 'gd-ii' }),
      retreatDraft({ id: 'done', code: 'c-done', status: 'finished', finishedAt: NOW }),
    )
    for (const caller of [gdAdmin, anon, kiemSoat]) {
      await expectDomainError(save([], caller), 'FORBIDDEN')
    }
    for (const caller of [gdAdmin, anon]) {
      await expectDomainError(callData('retreat-sessions/list', { retreatId: 'r1' }, caller), 'FORBIDDEN')
    }
    await expectDomainError(save([], hePhaiAdmin, 'done'), 'FORBIDDEN')
    await expectDomainError(save([], hePhaiAdmin, 'nope'), 'NOT_FOUND')
  })

  it('lists with an index', async () => {
    await seedRetreats(retreatDraft())
    const plans = await queryPlansOf('retreat-sessions/list', { retreatId: 'r1' }, gdAdmin)
    expect(fullTableScans(plans)).toEqual([])
  })
})

describe('retreat-staff', () => {
  const staff = (retreatId = 'r1', caller = hePhaiAdmin) =>
    callData<RetreatStaffMember[]>('retreat-staff/list', { retreatId }, caller)

  it('adds a lowercased email once, lists and removes it', async () => {
    await seedRetreats(retreatDraft())
    const added = await callData<RetreatStaffMember>(
      'retreat-staff/add',
      { retreatId: 'r1', email: ' Thu.Ky@Gmail.com ' },
      gdAdmin,
    )
    expect(added).toEqual({ email: 'thu.ky@gmail.com', addedBy: 'gd-admin', addedAt: NOW })
    expect(
      await callData('retreat-staff/add', { retreatId: 'r1', email: 'thu.ky@gmail.com' }, hePhaiAdmin, '2026-07-26T00:00:00.000Z'),
    ).toEqual(added)
    await callData('retreat-staff/add', { retreatId: 'r1', email: 'a@b.vn' }, gdAdmin)
    expect((await staff('r1', gdAdmin)).map((member) => member.email)).toEqual(['a@b.vn', 'thu.ky@gmail.com'])

    expect(await callData('retreat-staff/remove', { retreatId: 'r1', email: 'THU.KY@gmail.com' }, gdAdmin)).toEqual({
      ok: true,
    })
    expect((await staff()).map((member) => member.email)).toEqual(['a@b.vn'])
  })

  it('rejects an invalid email', async () => {
    await seedRetreats(retreatDraft())
    for (const email of ['', 'no-at', 'a@b', undefined]) {
      await expectDomainError(callData('retreat-staff/add', { retreatId: 'r1', email }, gdAdmin), 'INVALID_INPUT')
    }
  })

  it('refuses other org units, anon and kiểm soát; a giáo đoàn admin only views a hệ phái retreat’s staff', async () => {
    await seedRetreats(retreatDraft({ orgUnitId: 'gd-ii' }), hePhaiRetreatDraft({ code: 'c-hp' }))
    for (const caller of [gdAdmin, anon, kiemSoat]) {
      await expectDomainError(callData('retreat-staff/add', { retreatId: 'r1', email: 'a@b.vn' }, caller), 'FORBIDDEN')
      await expectDomainError(callData('retreat-staff/remove', { retreatId: 'r1', email: 'a@b.vn' }, caller), 'FORBIDDEN')
    }
    await expectDomainError(staff('r1', gdAdmin), 'FORBIDDEN')
    await callData('retreat-staff/add', { retreatId: 'r-hp', email: 'a@b.vn' }, secretary)
    expect((await staff('r-hp', gdAdmin)).map((member) => member.email)).toEqual(['a@b.vn'])
    await expectDomainError(callData('retreat-staff/add', { retreatId: 'r-hp', email: 'c@d.vn' }, gdAdmin), 'FORBIDDEN')
  })
})
