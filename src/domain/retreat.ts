import { DomainError } from './errors'

export type RetreatType = 'giao_doan' | 'he_phai'

export type RetreatStatus = 'draft' | 'open' | 'closed' | 'finalized' | 'finished'

export type QuyenDangKy = 'tu_dang_ky' | 'proxy_only' | 'both'

export type RetreatLoai =
  | 'truyen_thong'
  | 'boi_duong_tru_tri'
  | 'boi_duong_toan_he_phai'
  | 'song_chung_tu_hoc'
  | 'gioi_dinh'
  | 'boi_duong_noi_bo'
  | 'chuyen_de'
  | 'khac'

export type RetreatExtraFieldKind =
  | 'short_text'
  | 'paragraph'
  | 'number'
  | 'date'
  | 'boolean'
  | 'single_choice'

export type RetreatExtraField = {
  key: string
  label: string
  kind: RetreatExtraFieldKind
  options?: string[]
  required: boolean
}

export type RetreatMinGiaoPham = 'sa_di' | 'ty_kheo' | 'dai_duc' | 'thuong_toa'

export type RetreatDoiTuong = {
  gioiBo: 'both' | 'tang' | 'ni'
  minGiaoPham: RetreatMinGiaoPham | null
  minHaLap: number | null
  ghiChu: string
}

export type RetreatCertificate = {
  enabled: boolean
  minRatePct: number
  signerName: string
  signatureImagePath: string | null
  sealImagePath: string | null
}

export type Retreat = {
  id: string
  type: RetreatType
  /** Null iff type is `he_phai`. */
  orgUnitId: string | null
  loai: RetreatLoai
  /** Short unique code used in certificate numbers. */
  code: string
  name: string
  diaDiem: string
  /** Optional (R4); legacy rows may still have text. */
  noiDung?: string
  doiTuong: RetreatDoiTuong
  thoiGianBatDau: string
  thoiGianKetThuc: string
  dangKyMoTu: string
  dangKyDongLuc: string
  extraFields: RetreatExtraField[]
  quyenDangKy: QuyenDangKy
  /** He-phai only: which giáo đoàn may register. */
  participatingOrgUnitIds: 'all' | string[]
  certificate: RetreatCertificate
  status: RetreatStatus
  finalizedAt: string | null
  finishedAt: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
}

export type RetreatWritableFields = Omit<
  Retreat,
  | 'id'
  | 'type'
  | 'orgUnitId'
  | 'code'
  | 'status'
  | 'finalizedAt'
  | 'finishedAt'
  | 'createdBy'
  | 'createdAt'
  | 'updatedAt'
>

export const RETREAT_LOAI_VALUES: readonly RetreatLoai[] = [
  'truyen_thong',
  'boi_duong_tru_tri',
  'boi_duong_toan_he_phai',
  'song_chung_tu_hoc',
  'gioi_dinh',
  'boi_duong_noi_bo',
  'chuyen_de',
  'khac',
]

export const RETREAT_STATUSES: readonly RetreatStatus[] = [
  'draft',
  'open',
  'closed',
  'finalized',
  'finished',
]

export const DEFAULT_RETREAT_CERTIFICATE: RetreatCertificate = {
  enabled: false,
  minRatePct: 80,
  signerName: '',
  signatureImagePath: null,
  sealImagePath: null,
}

export const DEFAULT_RETREAT_DOI_TUONG: RetreatDoiTuong = {
  gioiBo: 'both',
  minGiaoPham: null,
  minHaLap: null,
  ghiChu: '',
}

const QUYEN_DANG_KY: readonly QuyenDangKy[] = ['tu_dang_ky', 'proxy_only', 'both']

function assertNonEmpty(value: string, field: string): void {
  if (!value.trim()) {
    throw new DomainError('INVALID_INPUT', `${field} is required`)
  }
}

export function assertCanOpen(status: RetreatStatus): void {
  if (status !== 'draft' && status !== 'closed') {
    throw new DomainError('INVALID_STATUS', `Cannot open retreat with status ${status}`)
  }
}

export function assertCanClose(status: RetreatStatus): void {
  if (status !== 'open') {
    throw new DomainError('INVALID_STATUS', `Cannot close retreat with status ${status}`)
  }
}

export function assertCanDelete(status: RetreatStatus): void {
  if (status !== 'draft') {
    throw new DomainError('INVALID_STATUS', `Cannot delete retreat with status ${status}`)
  }
}

/**
 * Structural checks for writable retreat fields (R4). Prefer
 * `assertRetreatFormFields` / `validateRetreatFormFields` when the caller also
 * knows the session count (R47 / AC5).
 */
export function validateRetreatFields(fields: RetreatWritableFields): void {
  assertNonEmpty(fields.name, 'name')
  assertNonEmpty(fields.diaDiem, 'diaDiem')
  assertNonEmpty(fields.thoiGianBatDau, 'thoiGianBatDau')
  assertNonEmpty(fields.thoiGianKetThuc, 'thoiGianKetThuc')
  assertNonEmpty(fields.dangKyMoTu, 'dangKyMoTu')
  assertNonEmpty(fields.dangKyDongLuc, 'dangKyDongLuc')

  if (!(RETREAT_LOAI_VALUES as readonly string[]).includes(fields.loai)) {
    throw new DomainError('INVALID_INPUT', 'Invalid loai')
  }

  if (!(QUYEN_DANG_KY as readonly string[]).includes(fields.quyenDangKy)) {
    throw new DomainError('INVALID_INPUT', 'Invalid quyenDangKy')
  }

  if (
    fields.certificate.enabled &&
    (fields.certificate.minRatePct < 0 || fields.certificate.minRatePct > 100)
  ) {
    throw new DomainError('INVALID_INPUT', 'Invalid certificate minRatePct')
  }

  const seen = new Set<string>()
  for (const field of fields.extraFields) {
    if (!field.key.trim()) {
      throw new DomainError('INVALID_INPUT', 'extraField key is required')
    }
    if (seen.has(field.key)) {
      throw new DomainError('INVALID_INPUT', 'Duplicate extraField key')
    }
    seen.add(field.key)
    if (field.kind === 'single_choice' && (field.options?.length ?? 0) < 2) {
      throw new DomainError('INVALID_INPUT', 'single_choice needs at least 2 options')
    }
  }
}
