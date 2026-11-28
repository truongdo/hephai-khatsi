import { describe, expect, it } from 'vitest'
import { DomainError } from './errors'
import {
  DEFAULT_RETREAT_CERTIFICATE,
  DEFAULT_RETREAT_DOI_TUONG,
  type RetreatWritableFields,
} from './retreat'
import {
  assertExtraFieldsEditable,
  assertRetreatFormFields,
  generateExtraFieldKey,
  validateRetreatFormFields,
} from './retreatFormValidation'

const validFields = (): RetreatWritableFields => ({
  name: 'Khóa tu hè',
  diaDiem: 'TX Trung Tâm',
  noiDung: 'Thiền',
  loai: 'khac',
  doiTuong: { ...DEFAULT_RETREAT_DOI_TUONG },
  thoiGianBatDau: '2026-08-01T00:00:00.000Z',
  thoiGianKetThuc: '2026-08-07T00:00:00.000Z',
  dangKyMoTu: '2026-07-01T00:00:00.000Z',
  dangKyDongLuc: '2026-07-20T00:00:00.000Z',
  extraFields: [],
  quyenDangKy: 'both',
  participatingOrgUnitIds: 'all',
  certificate: { ...DEFAULT_RETREAT_CERTIFICATE },
})

describe('validateRetreatFormFields', () => {
  it('accepts valid fields without sessions when certificate is off', () => {
    expect(validateRetreatFormFields(validFields()).valid).toBe(true)
  })

  it('flags required fields (AC2)', () => {
    const result = validateRetreatFormFields({
      ...validFields(),
      name: '  ',
      diaDiem: '',
    })
    expect(result.valid).toBe(false)
    expect(result.errors.name).toBe('REQUIRED')
    expect(result.errors.diaDiem).toBe('REQUIRED')
  })

  it('flags date order for retreat and registration windows (AC2)', () => {
    const result = validateRetreatFormFields({
      ...validFields(),
      thoiGianBatDau: '2026-08-10T00:00:00.000Z',
      thoiGianKetThuc: '2026-08-01T00:00:00.000Z',
      dangKyMoTu: '2026-07-20T00:00:00.000Z',
      dangKyDongLuc: '2026-07-01T00:00:00.000Z',
    })
    expect(result.errors.thoiGianKetThuc).toBe('DATE_ORDER')
    expect(result.errors.dangKyDongLuc).toBe('DATE_ORDER')
  })

  it('requires sessions when certificate is enabled (R47 / AC5)', () => {
    const result = validateRetreatFormFields(
      {
        ...validFields(),
        certificate: { ...DEFAULT_RETREAT_CERTIFICATE, enabled: true },
      },
      { sessionCount: 0 },
    )
    expect(result.errors.certificate).toBe('CERTIFICATE_NEEDS_SESSIONS')
  })

  it('accepts enabled certificate with at least one session', () => {
    const result = validateRetreatFormFields(
      {
        ...validFields(),
        certificate: { ...DEFAULT_RETREAT_CERTIFICATE, enabled: true },
      },
      { sessionCount: 1 },
    )
    expect(result.valid).toBe(true)
  })

  it('requires at least two options for single_choice (AC3)', () => {
    const result = validateRetreatFormFields({
      ...validFields(),
      extraFields: [
        { key: 'a', label: 'A', kind: 'single_choice', options: ['x'], required: false },
      ],
    })
    expect(result.errors.extraFields).toBe('SINGLE_CHOICE_OPTIONS')
  })
})

describe('assertRetreatFormFields', () => {
  it('throws DomainError with field code', () => {
    expect(() => assertRetreatFormFields({ ...validFields(), name: '' })).toThrow(DomainError)
  })
})

describe('assertExtraFieldsEditable', () => {
  it('blocks removing or changing kind of answered fields (R5)', () => {
    const before = [
      { key: 'f1', label: 'A', kind: 'short_text' as const, required: false },
    ]
    expect(() =>
      assertExtraFieldsEditable(before, [], new Set(['f1'])),
    ).toThrow(DomainError)
    expect(() =>
      assertExtraFieldsEditable(
        before,
        [{ key: 'f1', label: 'A', kind: 'number', required: false }],
        new Set(['f1']),
      ),
    ).toThrow(DomainError)
  })

  it('allows label edits and free edits of unanswered fields', () => {
    const before = [
      { key: 'f1', label: 'A', kind: 'short_text' as const, required: false },
      { key: 'f2', label: 'B', kind: 'number' as const, required: false },
    ]
    expect(() =>
      assertExtraFieldsEditable(
        before,
        [
          { key: 'f1', label: 'A mới', kind: 'short_text', required: true },
          { key: 'f3', label: 'C', kind: 'date', required: false },
        ],
        new Set(['f1']),
      ),
    ).not.toThrow()
  })
})

describe('generateExtraFieldKey', () => {
  it('returns a unique fN key', () => {
    expect(generateExtraFieldKey([])).toBe('f1')
    expect(
      generateExtraFieldKey([{ key: 'f1', label: 'A', kind: 'short_text', required: false }]),
    ).toBe('f2')
  })
})
