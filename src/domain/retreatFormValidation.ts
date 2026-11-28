import { DomainError } from './errors'
import { isoToGmt7Date } from './gmt7Date'
import {
  RETREAT_LOAI_VALUES,
  type RetreatExtraField,
  type RetreatExtraFieldKind,
  type RetreatWritableFields,
} from './retreat'

/** Field keys the form maps to Mantine `error` props (AC2). */
export type RetreatFormFieldKey =
  | 'name'
  | 'loai'
  | 'diaDiem'
  | 'thoiGianBatDau'
  | 'thoiGianKetThuc'
  | 'dangKyMoTu'
  | 'dangKyDongLuc'
  | 'quyenDangKy'
  | 'certificate'
  | 'extraFields'
  | 'sessions'
  | 'participatingOrgUnitIds'
  | 'orgUnitId'
  | 'type'

export type RetreatFormErrorCode =
  | 'REQUIRED'
  | 'DATE_ORDER'
  | 'INVALID'
  | 'SINGLE_CHOICE_OPTIONS'
  | 'CERTIFICATE_NEEDS_SESSIONS'
  | 'EXTRA_FIELD_LOCKED'

export type RetreatFormValidationResult = {
  valid: boolean
  errors: Partial<Record<RetreatFormFieldKey, RetreatFormErrorCode>>
}

const QUYEN_DANG_KY = new Set(['tu_dang_ky', 'proxy_only', 'both'])
const EXTRA_KINDS = new Set<RetreatExtraFieldKind>([
  'short_text',
  'paragraph',
  'number',
  'date',
  'boolean',
  'single_choice',
])

function gmt7OrEmpty(iso: string): string {
  return isoToGmt7Date(iso) || iso.trim()
}

/**
 * Client-side field validation for the create/edit form (R4, R47, AC2, AC3, AC5).
 * `sessionCount` is the number of attendance sessions that will be saved with the retreat.
 */
export function validateRetreatFormFields(
  fields: RetreatWritableFields,
  options?: { sessionCount?: number },
): RetreatFormValidationResult {
  const errors: RetreatFormValidationResult['errors'] = {}

  if (!fields.name.trim()) errors.name = 'REQUIRED'
  if (!fields.diaDiem.trim()) errors.diaDiem = 'REQUIRED'
  if (!fields.thoiGianBatDau.trim()) errors.thoiGianBatDau = 'REQUIRED'
  if (!fields.thoiGianKetThuc.trim()) errors.thoiGianKetThuc = 'REQUIRED'
  if (!fields.dangKyMoTu.trim()) errors.dangKyMoTu = 'REQUIRED'
  if (!fields.dangKyDongLuc.trim()) errors.dangKyDongLuc = 'REQUIRED'

  if (!(RETREAT_LOAI_VALUES as readonly string[]).includes(fields.loai)) {
    errors.loai = 'INVALID'
  }
  if (!QUYEN_DANG_KY.has(fields.quyenDangKy)) {
    errors.quyenDangKy = 'INVALID'
  }

  const start = gmt7OrEmpty(fields.thoiGianBatDau)
  const end = gmt7OrEmpty(fields.thoiGianKetThuc)
  if (start && end && start > end) {
    errors.thoiGianKetThuc = 'DATE_ORDER'
  }

  const open = gmt7OrEmpty(fields.dangKyMoTu)
  const close = gmt7OrEmpty(fields.dangKyDongLuc)
  if (open && close && open > close) {
    errors.dangKyDongLuc = 'DATE_ORDER'
  }

  const seen = new Set<string>()
  for (const field of fields.extraFields) {
    if (!field.label.trim()) {
      errors.extraFields = 'REQUIRED'
      break
    }
    if (!EXTRA_KINDS.has(field.kind)) {
      errors.extraFields = 'INVALID'
      break
    }
    if (field.kind === 'single_choice' && (field.options?.filter((o) => o.trim()).length ?? 0) < 2) {
      errors.extraFields = 'SINGLE_CHOICE_OPTIONS'
      break
    }
    const key = field.key.trim()
    if (!key || seen.has(key)) {
      errors.extraFields = 'INVALID'
      break
    }
    seen.add(key)
  }

  if (fields.certificate.enabled) {
    if (fields.certificate.minRatePct < 0 || fields.certificate.minRatePct > 100) {
      errors.certificate = 'INVALID'
    } else if ((options?.sessionCount ?? 0) < 1) {
      errors.certificate = 'CERTIFICATE_NEEDS_SESSIONS'
    }
  }

  if (
    fields.participatingOrgUnitIds !== 'all' &&
    (!Array.isArray(fields.participatingOrgUnitIds) ||
      fields.participatingOrgUnitIds.some((id) => typeof id !== 'string' || !id.trim()))
  ) {
    errors.participatingOrgUnitIds = 'INVALID'
  }

  return { valid: Object.keys(errors).length === 0, errors }
}

/** Throws DomainError when form validation fails (Worker / use-cases). */
export function assertRetreatFormFields(
  fields: RetreatWritableFields,
  options?: { sessionCount?: number },
): void {
  const result = validateRetreatFormFields(fields, options)
  if (result.valid) return
  const [field, code] = Object.entries(result.errors)[0]!
  throw new DomainError('INVALID_INPUT', `${field}: ${code}`)
}

/**
 * R5: fields that already have answers may only change label/required/options
 * (not key or kind), and must not be removed.
 */
export function assertExtraFieldsEditable(
  before: RetreatExtraField[],
  after: RetreatExtraField[],
  answeredKeys: ReadonlySet<string>,
): void {
  const afterByKey = new Map(after.map((f) => [f.key, f]))
  for (const prev of before) {
    if (!answeredKeys.has(prev.key)) continue
    const next = afterByKey.get(prev.key)
    if (!next) {
      throw new DomainError('INVALID_INPUT', `extraFields: EXTRA_FIELD_LOCKED:${prev.key}`)
    }
    if (next.kind !== prev.kind || next.key !== prev.key) {
      throw new DomainError('INVALID_INPUT', `extraFields: EXTRA_FIELD_LOCKED:${prev.key}`)
    }
  }
}

/** System-generated key for a new extra-field question (AC3). */
export function generateExtraFieldKey(existing: readonly RetreatExtraField[]): string {
  const used = new Set(existing.map((f) => f.key))
  let n = existing.length + 1
  let key = `f${n}`
  while (used.has(key)) {
    n += 1
    key = `f${n}`
  }
  return key
}
