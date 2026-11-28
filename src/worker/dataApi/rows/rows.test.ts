import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_RETREAT_CERTIFICATE,
  DEFAULT_RETREAT_DOI_TUONG,
} from '#/domain/retreat'
import { buildMemberDerivedSortFields } from '#/domain/listSortKeys'
import { ORG_UNIT_SEED } from '#/domain/orgUnitSeed'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type { Member, Temple } from '#/domain/types'
import {
  auditLog,
  fillerInvite,
  fullMember,
  cancelledRegistration,
  fullTemple,
  heLapRetreat,
  minimalMember,
  minimalTemple,
  pendingSelfRegistration,
  rejectedProxyRegistration,
  retreat,
  retreatInvite,
} from '../test/fixtures'
import { auditLogFromRow, auditLogToRow } from './auditLog'
import { inviteFromRow, inviteToRow } from './invite'
import { memberFromRow, memberToRow } from './member'
import { orgUnitFromRow, orgUnitSeedSql, orgUnitToRow } from './orgUnit'
import { registrationFromRow, registrationToRow } from './registration'
import { retreatFromRow, retreatToRow } from './retreat'
import { templeFromRow, templeManagerPhoneRows, templeToRow } from './temple'

describe('member rows', () => {
  it.each([
    ['minimal', minimalMember],
    ['full', fullMember],
  ])('round-trips a %s member', (_, member) => {
    expect(memberFromRow(memberToRow(member))).toEqual(member)
  })

  it('keeps the same keys after a round trip', () => {
    expect(Object.keys(memberFromRow(memberToRow(minimalMember))).sort()).toEqual(
      Object.keys(minimalMember).sort(),
    )
  })

  it('fills the filter and sort columns', () => {
    const row = memberToRow(fullMember)
    expect(row).toMatchObject({
      org_unit_id: 'ni-gd-i',
      sangha_type: 'ni',
      status: 'locked',
      phone: '0912345678',
      giao_pham_he_phai_rank: 'ni_su',
      giao_pham_he_phai_rank_order: 3,
      ha_lap_tab_rank: 'ni_su',
      tinh_trang: 'sinh_hoat',
      directory_role: 'giao_doan_admin',
      tho_gioi_ty_kheo_year: 2001,
    })
  })

  it('keeps thoGioiTyKheoYear in its column, not the data JSON', () => {
    const data = JSON.parse(memberToRow(fullMember).data) as Record<string, unknown>
    expect(data).not.toHaveProperty('thoGioiTyKheoYear')
    expect(memberToRow(minimalMember).tho_gioi_ty_kheo_year).toBeNull()
    expect(memberFromRow(memberToRow(minimalMember))).not.toHaveProperty('thoGioiTyKheoYear')
  })

  it('writes the thọ giới year derived from the precept dates', () => {
    const member: Member = {
      ...minimalMember,
      gioiTyKheo: { ngayGh: '1990-04-08', ngayHePhai: '1991-04-15' },
    }
    const derived = { ...member, ...buildMemberDerivedSortFields(member, 'Giáo đoàn I') }
    expect(memberToRow(derived).tho_gioi_ty_kheo_year).toBe(1991)
  })

  it('keeps column fields out of the data JSON', () => {
    const data = JSON.parse(memberToRow(fullMember).data) as Record<string, unknown>
    expect(data).not.toHaveProperty('id')
    expect(data).not.toHaveProperty('status')
    expect(data).not.toHaveProperty('tinhTrang')
    expect(data).toHaveProperty('dienThoai', '+84 912 345 678')
    expect(data).toHaveProperty('giaoPhamHePhai')
  })

  it('leaves an invalid or missing phone unindexed', () => {
    expect(memberToRow({ ...minimalMember, dienThoai: '123' }).phone).toBeNull()
    expect(memberToRow(minimalMember).phone).toBeNull()
  })

  it('stores nullable fields missing from older documents as NULL', () => {
    const {
      lockedAt: _lockedAt,
      editRequestedAt: _editRequestedAt,
      editRequestedBy: _editRequestedBy,
      ...legacy
    } = fullMember
    const row = memberToRow(legacy as Member)
    expect(row).toMatchObject({ locked_at: null, edit_requested_at: null, edit_requested_by: null })
    expect(memberFromRow(row)).toEqual({
      ...fullMember,
      lockedAt: null,
      editRequestedAt: null,
      editRequestedBy: null,
    })
  })

  it('reads a cleared tinhTrang back as absent', () => {
    const cleared: Member = { ...fullMember, tinhTrang: null }
    expect(memberToRow(cleared).tinh_trang).toBeNull()
    expect(memberFromRow(memberToRow(cleared))).not.toHaveProperty('tinhTrang')
  })
})

describe('temple rows', () => {
  it.each([
    ['minimal', minimalTemple],
    ['full', fullTemple],
  ])('round-trips a %s temple', (_, temple) => {
    expect(templeFromRow(templeToRow(temple))).toEqual(temple)
  })

  it('stores nullable fields missing from older documents as NULL', () => {
    const { inviteId: _inviteId, lockedBy: _lockedBy, ...legacy } = fullTemple
    expect(templeFromRow(templeToRow(legacy as Temple))).toEqual({ ...fullTemple, inviteId: null, lockedBy: null })
  })

  it('defaults a missing photoPath to null', () => {
    const { photoPath: _photoPath, ...legacy } = minimalTemple
    const row = templeToRow(legacy as Temple)
    expect(templeFromRow(row).photoPath).toBeNull()
  })

  it('builds one phone row per distinct manager phone', () => {
    expect(
      templeManagerPhoneRows({ ...fullTemple, managerPhones: ['0901234567', '0901234567', '0912345678'] }),
    ).toEqual([
      { temple_id: 'temple-1', org_unit_id: 'gd-i', phone: '0901234567' },
      { temple_id: 'temple-1', org_unit_id: 'gd-i', phone: '0912345678' },
    ])
  })
})

describe('invite rows', () => {
  it.each([
    ['filler', fillerInvite],
    ['retreat registration', retreatInvite],
  ])('round-trips a %s invite', (_, invite) => {
    expect(inviteFromRow(inviteToRow(invite))).toEqual(invite)
  })

  it('rejects an invite whose token is not its id', () => {
    expect(() => inviteToRow({ ...fillerInvite, token: 'other' })).toThrow('Invite token must equal its id')
  })
})

describe('org unit rows', () => {
  it.each(ORG_UNIT_SEED.map((unit) => [unit.id, unit] as const))('round-trips %s', (_, unit) => {
    expect(orgUnitFromRow(orgUnitToRow(unit))).toEqual(unit)
  })

  it('escapes quotes in the seed SQL', () => {
    expect(orgUnitSeedSql([{ ...ORG_UNIT_SEED[0]!, name: "Giáo đoàn 'I'" }])).toContain(
      "'Giáo đoàn ''I'''",
    )
  })

  it('matches the committed seed migration (run pnpm db:seed-sql:org-units)', () => {
    const migration = readFileSync(
      new URL('../../../../migrations/0002_seed_org_units.sql', import.meta.url),
      'utf8',
    )
    expect(migration).toBe(orgUnitSeedSql(ORG_UNIT_SEED))
  })
})

describe('audit log rows', () => {
  it('round-trips an entry with its parent', () => {
    const row = auditLogToRow({ type: 'members', id: fullMember.id }, auditLog)
    expect(row).toMatchObject({ parent_type: 'members', parent_id: fullMember.id, id: 'log-1' })
    expect(auditLogFromRow(row)).toEqual(auditLog)
  })

  it('keeps a null summary', () => {
    const entry = { ...auditLog, action: 'locked' as const, changes: [], summary: null }
    expect(auditLogFromRow(auditLogToRow({ type: 'temples', id: 't' }, entry))).toEqual(entry)
  })
})

describe('retreat rows', () => {
  it.each([
    ['giao_doan', retreat],
    ['he_phai', heLapRetreat],
  ])('round-trips a %s retreat', (_, fixture) => {
    expect(retreatFromRow(retreatToRow(fixture))).toEqual(fixture)
  })

  it('fills the column fields and keeps them out of the data JSON', () => {
    const row = retreatToRow(heLapRetreat)
    expect(row).toMatchObject({
      org_unit_id: null,
      loai: 'boi_duong_toan_he_phai',
      code: 'hp7c8d',
      start_date: '2026-08-01',
      end_date: '2026-08-07',
      finalized_at: '2026-07-21T00:00:00.000Z',
      finished_at: null,
    })
    const data = JSON.parse(row.data) as Record<string, unknown>
    for (const key of ['loai', 'code', 'finalizedAt', 'finishedAt', 'orgUnitId', 'status']) {
      expect(data).not.toHaveProperty(key)
    }
    expect(data).toHaveProperty('thoiGianBatDau', heLapRetreat.thoiGianBatDau)
  })

  it('reads legacy data written before the lifecycle', () => {
    const {
      doiTuong: _doiTuong,
      certificate: _certificate,
      participatingOrgUnitIds: _participating,
      extraFields: _extraFields,
      ...current
    } = JSON.parse(retreatToRow(retreat).data) as Record<string, unknown>
    const legacy = {
      ...current,
      doiTuongThamDu: 'Tăng ni',
      extraFields: [{ key: 'size_ao', label: 'Cỡ áo', required: true }],
    }
    const read = retreatFromRow({ ...retreatToRow(retreat), data: JSON.stringify(legacy) })
    expect(read).toEqual({
      ...retreat,
      doiTuong: { ...DEFAULT_RETREAT_DOI_TUONG, ghiChu: 'Tăng ni' },
      extraFields: [{ key: 'size_ao', label: 'Cỡ áo', kind: 'short_text', required: true }],
      participatingOrgUnitIds: 'all',
      certificate: DEFAULT_RETREAT_CERTIFICATE,
    })
    expect(read).not.toHaveProperty('doiTuongThamDu')
  })

  it('prefers doiTuong over legacy doiTuongThamDu and keeps the extra field kind', () => {
    const current = JSON.parse(retreatToRow(heLapRetreat).data) as Record<string, unknown>
    const read = retreatFromRow({
      ...retreatToRow(heLapRetreat),
      data: JSON.stringify({
        ...current,
        doiTuong: { gioiBo: 'ni', minGiaoPham: 'ty_kheo', minHaLap: 5, ghiChu: '' },
        doiTuongThamDu: 'ignored',
        extraFields: [{ key: 'ngay', label: 'Ngày', kind: 'date', required: false }],
      }),
    })
    expect(read.doiTuong).toEqual({ gioiBo: 'ni', minGiaoPham: 'ty_kheo', minHaLap: 5, ghiChu: '' })
    expect(read.extraFields).toEqual([{ key: 'ngay', label: 'Ngày', kind: 'date', required: false }])
  })
})

describe('registration rows', () => {
  it.each([
    ['pending self', pendingSelfRegistration],
    ['rejected proxy', rejectedProxyRegistration],
    ['cancelled withdrawn', cancelledRegistration],
  ])('round-trips a %s registration', (_, registration) => {
    expect(registrationFromRow(registrationToRow(registration))).toEqual(registration)
  })

  it('keeps the lifecycle fields in columns, and only extraAnswers in data', () => {
    const row = registrationToRow(cancelledRegistration)
    expect(row).toMatchObject({
      participation: 'withdrawn',
      room: 'A1',
      qr_token: 'qr-token-1',
      withdraw_reason: 'Bệnh',
      cancelled_by: 'admin-1',
      cancelled_at: '2026-07-10T00:00:00.000Z',
    })
    expect(JSON.parse(row.data)).toEqual({ extraAnswers: cancelledRegistration.extraAnswers })
  })

  it('round-trips typed extra answers', () => {
    const registration = {
      ...pendingSelfRegistration,
      extraAnswers: { size_ao: 'M', so_nguoi: 2, an_chay: true },
    }
    expect(registrationFromRow(registrationToRow(registration))).toEqual(registration)
  })

  it('stores nullable fields missing from older documents as NULL', () => {
    const { approvedBy: _approvedBy, approvedAt: _approvedAt, ...legacy } = pendingSelfRegistration
    expect(registrationFromRow(registrationToRow(legacy as RetreatRegistration))).toEqual(
      pendingSelfRegistration,
    )
  })
})
