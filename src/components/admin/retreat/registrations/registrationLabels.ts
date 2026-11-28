import type { RetreatExtraField } from '#/domain/retreat'
import type { EligibilityWarning } from '#/domain/retreatEligibility'
import type { RegisteredVia, RegistrationStatus } from '#/domain/retreatRegistration'
import { m } from '#/paraglide/messages'
import type {
  RegistrationAnswers,
  RegistrationListMember,
} from '#/repositories/retreatRegistrationRepo'

export const REGISTRATION_STATUS_COLOR: Record<RegistrationStatus, string> = {
  pending: 'jade',
  approved: 'teal',
  rejected: 'clay',
  cancelled: 'gray',
}

export function registrationStatusLabel(status: RegistrationStatus): string {
  switch (status) {
    case 'pending':
      return m.admin_retreat_registrations_status_pending()
    case 'approved':
      return m.admin_retreat_registrations_status_approved()
    case 'rejected':
      return m.admin_retreat_registrations_status_rejected()
    case 'cancelled':
      return m.admin_retreat_registrations_status_cancelled()
  }
}

export function registeredViaLabel(via: RegisteredVia): string {
  return via === 'self'
    ? m.admin_retreat_registrations_registered_via_self()
    : m.admin_retreat_registrations_registered_via_proxy()
}

export function eligibilityWarningLabel(warning: EligibilityWarning): string {
  switch (warning) {
    case 'wrong_gioi_bo':
      return m.retreat_review_warning_wrong_gioi_bo()
    case 'insufficient_giao_pham':
      return m.retreat_review_warning_insufficient_giao_pham()
    case 'insufficient_ha_lap':
      return m.retreat_review_warning_insufficient_ha_lap()
    case 'missing_giao_pham_or_ha_lap':
      return m.retreat_review_warning_missing_giao_pham_or_ha_lap()
  }
}

type MemberNames = Pick<RegistrationListMember, 'id' | 'phapDanh' | 'theDanh'>

/** Pháp danh first; the id only when the profile has no name at all. */
export function memberTitle(member: MemberNames): string {
  return member.phapDanh || member.theDanh || member.id
}

/** `0903…112`: enough to tell two members apart without showing the whole number. */
export function shortPhone(phone: string | null): string | null {
  const digits = phone?.replace(/\s+/g, '') ?? ''
  if (digits.length < 8) return digits || null
  return `${digits.slice(0, 4)}…${digits.slice(-3)}`
}

/** Thế danh (when the title is the pháp danh) and the short phone. */
export function memberSubtitle(member: MemberNames & Pick<RegistrationListMember, 'dienThoai'>): string {
  return [member.phapDanh ? member.theDanh : null, shortPhone(member.dienThoai)]
    .filter(Boolean)
    .join(' · ')
}

function formatAnswer(field: RetreatExtraField, value: string | number | boolean): string {
  if (typeof value === 'boolean') {
    return value ? m.retreat_portal_extra_boolean_yes() : m.retreat_portal_extra_boolean_no()
  }
  if (field.kind === 'date' && typeof value === 'string') {
    const [year, month, day] = value.split('-')
    if (year && month && day) return `${day}/${month}/${year}`
  }
  return String(value)
}

/** The answers in the retreat's field order, empty ones skipped: `Xe khách · 04/01 · Có`. */
export function answersSummary(fields: RetreatExtraField[], answers: RegistrationAnswers): string {
  return fields
    .flatMap((field) => {
      const value = answers[field.key]
      return value === undefined || value === '' ? [] : [formatAnswer(field, value)]
    })
    .join(' · ')
}
