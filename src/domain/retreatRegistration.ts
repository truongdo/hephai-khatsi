import { DomainError } from './errors'
import type { QuyenDangKy, Retreat, RetreatExtraField } from './retreat'

export type RegistrationStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

export type RegistrationParticipation =
  | 'official'
  | 'not_official'
  | 'withdrawn'
  | 'completed'
  | 'not_passed'

export type RegisteredVia = 'self' | 'proxy'

export type RetreatRegistration = {
  id: string
  retreatId: string
  memberId: string
  orgUnitId: string
  registeredVia: RegisteredVia
  registeredBy: string | null
  extraAnswers: Record<string, string | number | boolean>
  status: RegistrationStatus
  rejectionReason: string | null
  approvedBy: string | null
  approvedAt: string | null
  participation: RegistrationParticipation | null
  room: string | null
  /** Never sent to staff lists except the cards routes. */
  qrToken: string | null
  withdrawReason: string | null
  cancelledBy: string | null
  cancelledAt: string | null
  createdAt: string
  updatedAt: string
}

export function retreatRegistrationId(retreatId: string, memberId: string): string {
  return `${retreatId}_${memberId}`
}

export function assertRegistrationOpen(
  retreat: Pick<Retreat, 'status' | 'dangKyMoTu' | 'dangKyDongLuc'>,
  nowIso: string,
): void {
  if (retreat.status !== 'open') {
    throw new DomainError('INVALID_STATUS', 'Registration is not open')
  }
  if (nowIso < retreat.dangKyMoTu || nowIso > retreat.dangKyDongLuc) {
    throw new DomainError('INVALID_INPUT', 'Registration is outside the allowed window')
  }
}

export function assertQuyenAllows(quyen: QuyenDangKy, via: RegisteredVia): void {
  if (via === 'self' && quyen === 'proxy_only') {
    throw new DomainError('INVALID_INPUT', 'Self registration is not allowed')
  }
  if (via === 'proxy' && quyen === 'tu_dang_ky') {
    throw new DomainError('INVALID_INPUT', 'Proxy registration is not allowed')
  }
}

/** @deprecated Prefer typed `validateExtraAnswers` in retreatRegistrationRules. */
export function validateExtraAnswers(
  extraFields: RetreatExtraField[],
  answers: Record<string, string | number | boolean>,
): void {
  for (const field of extraFields) {
    if (!field.required) continue
    const value = answers[field.key]
    if (value === undefined || value === null || value === '') {
      throw new DomainError('INVALID_INPUT', `Missing required answer: ${field.key}`)
    }
    if (typeof value === 'string' && !value.trim()) {
      throw new DomainError('INVALID_INPUT', `Missing required answer: ${field.key}`)
    }
  }
}

export function assertMemberOrgMatches(
  memberOrgUnitId: string,
  retreatOrgUnitId: string | null,
): void {
  if (retreatOrgUnitId == null) return
  if (memberOrgUnitId !== retreatOrgUnitId) {
    throw new DomainError('FORBIDDEN', 'Member org unit does not match retreat org unit')
  }
}

export function normalizeRejectionReason(
  raw: string | null | undefined,
): string | null {
  if (raw == null) return null
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function assertRegistrationPending(status: RegistrationStatus): void {
  if (status !== 'pending') {
    throw new DomainError('INVALID_STATUS', 'Registration is not pending')
  }
}
