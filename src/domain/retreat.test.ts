import { describe, expect, it } from 'vitest'
import { DomainError } from './errors'
import {
  assertCanClose,
  assertCanDelete,
  assertCanOpen,
  validateRetreatFields,
  type RetreatWritableFields,
} from './retreat'
import { DEFAULT_RETREAT_CERTIFICATE, DEFAULT_RETREAT_DOI_TUONG } from '#/domain/retreat'

const validFields = (): RetreatWritableFields => ({
  name: 'Khóa tu hè',
  diaDiem: 'TX Trung Tâm',
  noiDung: 'Thiền',
  loai: 'khac' as const,
  doiTuong: { ...DEFAULT_RETREAT_DOI_TUONG, ghiChu: 'Tăng ni' },
  thoiGianBatDau: '2026-08-01T00:00:00.000Z',
  thoiGianKetThuc: '2026-08-07T00:00:00.000Z',
  dangKyMoTu: '2026-07-01T00:00:00.000Z',
  dangKyDongLuc: '2026-07-20T00:00:00.000Z',
  extraFields: [{ key: 'phong', label: 'Phòng', kind: 'short_text' as const, required: false }],
  quyenDangKy: 'both',
  participatingOrgUnitIds: 'all' as const,
  certificate: { ...DEFAULT_RETREAT_CERTIFICATE },
})

describe('assertCanOpen', () => {
  it('allows draft and closed', () => {
    expect(() => assertCanOpen('draft')).not.toThrow()
    expect(() => assertCanOpen('closed')).not.toThrow()
  })
  it('rejects open', () => {
    expect(() => assertCanOpen('open')).toThrow(DomainError)
  })
})

describe('assertCanClose', () => {
  it('allows open only', () => {
    expect(() => assertCanClose('open')).not.toThrow()
    expect(() => assertCanClose('draft')).toThrow(DomainError)
  })
})

describe('assertCanDelete', () => {
  it('allows draft only', () => {
    expect(() => assertCanDelete('draft')).not.toThrow()
    expect(() => assertCanDelete('open')).toThrow(DomainError)
  })
})

describe('validateRetreatFields', () => {
  it('accepts valid fields', () => {
    expect(() => validateRetreatFields(validFields())).not.toThrow()
  })
  it('does not require noiDung', () => {
    const { noiDung: _noiDung, ...fields } = validFields()
    expect(() => validateRetreatFields(fields)).not.toThrow()
  })
  it('rejects an unknown loai', () => {
    expect(() =>
      validateRetreatFields({ ...validFields(), loai: 'x' as RetreatWritableFields['loai'] }),
    ).toThrow(DomainError)
  })
  it('rejects single_choice with fewer than 2 options', () => {
    expect(() =>
      validateRetreatFields({
        ...validFields(),
        extraFields: [
          { key: 'a', label: 'A', kind: 'single_choice', options: ['x'], required: false },
        ],
      }),
    ).toThrow(DomainError)
  })
  it('rejects empty name', () => {
    expect(() =>
      validateRetreatFields({ ...validFields(), name: '  ' }),
    ).toThrow(DomainError)
  })
  it('rejects duplicate extraField keys', () => {
    expect(() =>
      validateRetreatFields({
        ...validFields(),
        extraFields: [
          { key: 'a', label: 'A', kind: 'short_text' as const, required: true },
          { key: 'a', label: 'B', kind: 'short_text' as const, required: false },
        ],
      }),
    ).toThrow(DomainError)
  })
})
