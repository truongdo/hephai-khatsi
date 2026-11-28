import {
  DEFAULT_RETREAT_CERTIFICATE,
  DEFAULT_RETREAT_DOI_TUONG,
  type Retreat,
} from '#/domain/retreat'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type {
  RegistrationListItem,
  RegistrationListMember,
  RegistrationStats,
} from '#/repositories/retreatRegistrationRepo'

export const sampleRetreat: Retreat = {
  id: 'r1',
  type: 'giao_doan',
  orgUnitId: 'gd-i',
  name: 'Khóa tu mùa hè',
  diaDiem: 'Chùa A',
  noiDung: 'Nội dung',
  loai: 'khac',
  code: 'abc123',
  doiTuong: { ...DEFAULT_RETREAT_DOI_TUONG, ghiChu: 'Tăng ni' },
  participatingOrgUnitIds: 'all',
  certificate: { ...DEFAULT_RETREAT_CERTIFICATE },
  finalizedAt: null,
  finishedAt: null,
  thoiGianBatDau: '2026-08-01T08:00:00.000Z',
  thoiGianKetThuc: '2026-08-10T18:00:00.000Z',
  dangKyMoTu: '2026-07-01T00:00:00.000Z',
  dangKyDongLuc: '2026-07-31T23:59:00.000Z',
  extraFields: [{ key: 'note', label: 'Ghi chú', kind: 'short_text', required: false }],
  quyenDangKy: 'both',
  status: 'open',
  createdBy: 'admin-uid',
  createdAt: '2026-07-19T10:00:00.000Z',
  updatedAt: '2026-07-19T10:00:00.000Z',
}

export function makeRegistration(
  overrides: Partial<RetreatRegistration> & Pick<RetreatRegistration, 'id' | 'status'>,
): RetreatRegistration {
  return {
    retreatId: 'r1',
    memberId: 'm1',
    orgUnitId: 'gd-i',
    registeredVia: 'self',
    registeredBy: null,
    extraAnswers: {},
    rejectionReason: null,
    approvedBy: null,
    approvedAt: null,
    participation: null,
    room: null,
    qrToken: null,
    withdrawReason: null,
    cancelledBy: null,
    cancelledAt: null,
    createdAt: '2026-07-20T10:00:00.000Z',
    updatedAt: '2026-07-20T10:00:00.000Z',
    ...overrides,
  }
}

export function makeListItem(
  registration: RetreatRegistration,
  options: {
    member?: Partial<RegistrationListMember>
    orgUnit?: { id: string; name: string }
    warnings?: RegistrationListItem['warnings']
  } = {},
): RegistrationListItem {
  return {
    registration,
    member: {
      id: registration.memberId,
      phapDanh: 'Giác Minh',
      theDanh: 'Lê Văn A',
      dienThoai: '0903123112',
      sanghaType: 'tang',
      giaoPhamHePhaiRank: 'ty_kheo',
      thoGioiTyKheoYear: 1992,
      haLap: 34,
      ...options.member,
    },
    orgUnit: { id: registration.orgUnitId, name: 'Giáo đoàn I', sortOrder: 1, ...options.orgUnit },
    warnings: options.warnings ?? [],
  }
}

export function makeStats(overrides: Partial<RegistrationStats> = {}): RegistrationStats {
  return { total: 3, pending: 1, approved: 1, rejected: 1, ...overrides }
}
