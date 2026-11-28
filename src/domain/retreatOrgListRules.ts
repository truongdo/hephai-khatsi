import { DomainError } from './errors'
import { isValidStatusTransition } from './retreatLifecycle'
import { effectiveOrgListStatus, type OrgListStatus } from './retreatOrgList'
import type { Retreat } from './retreat'

/**
 * R18: send the org unit's official list up (hệ phái retreat only).
 * Retreat must be closed; the part has at least one registration and no pending.
 */
export function assertCanSendOrgList(input: {
  retreat: Pick<Retreat, 'type' | 'status'>
  orgListStatus: OrgListStatus | null
  hasRegistrations: boolean
  hasPending: boolean
}): void {
  const { retreat, orgListStatus, hasRegistrations, hasPending } = input
  if (retreat.type !== 'he_phai') {
    throw new DomainError('INVALID_STATUS', 'Org lists are only sent for he phai retreats')
  }
  if (retreat.status !== 'closed') {
    throw new DomainError('INVALID_STATUS', 'Retreat must be closed before sending the org list')
  }
  const status = effectiveOrgListStatus(orgListStatus)
  if (status !== 'chua_gui' && status !== 'da_tra_lai') {
    throw new DomainError('INVALID_STATUS', 'Org list is already sent or accepted')
  }
  if (!hasRegistrations) {
    throw new DomainError('INVALID_STATUS', 'Org unit has no registrations to send')
  }
  if (hasPending) {
    throw new DomainError('INVALID_STATUS', 'Org unit still has pending registrations')
  }
}

/** R19: accept a list that was sent. */
export function assertCanAcceptOrgList(input: {
  retreat: Pick<Retreat, 'type' | 'status'>
  orgListStatus: OrgListStatus | null
}): void {
  const { retreat, orgListStatus } = input
  if (retreat.type !== 'he_phai') {
    throw new DomainError('INVALID_STATUS', 'Org lists are only decided for he phai retreats')
  }
  if (retreat.status === 'finalized' || retreat.status === 'finished') {
    throw new DomainError('INVALID_STATUS', 'Retreat is already finalized')
  }
  if (effectiveOrgListStatus(orgListStatus) !== 'da_gui') {
    throw new DomainError('INVALID_STATUS', 'Org list must be sent before it can be accepted')
  }
}

/**
 * R19: return a list that was sent or already accepted (until finalize).
 * Note is required (non-empty after trim).
 */
export function assertCanReturnOrgList(input: {
  retreat: Pick<Retreat, 'type' | 'status'>
  orgListStatus: OrgListStatus | null
  note: string
}): void {
  const { retreat, orgListStatus, note } = input
  if (retreat.type !== 'he_phai') {
    throw new DomainError('INVALID_STATUS', 'Org lists are only decided for he phai retreats')
  }
  if (retreat.status === 'finalized' || retreat.status === 'finished') {
    throw new DomainError('INVALID_STATUS', 'Retreat is already finalized')
  }
  const status = effectiveOrgListStatus(orgListStatus)
  if (status !== 'da_gui' && status !== 'da_nhan') {
    throw new DomainError('INVALID_STATUS', 'Org list must be sent or accepted before it can be returned')
  }
  if (!note.trim()) {
    throw new DomainError('INVALID_INPUT', 'Return note is required')
  }
}

/**
 * R20: hệ phái finalize when at least one org list is accepted.
 * Callers that show the confirmation dialog list org units that still have
 * registrations but are not `da_nhan`.
 */
export function assertCanFinalizeHePhai(input: {
  retreat: Pick<Retreat, 'type' | 'status'>
  acceptedListCount: number
}): void {
  const { retreat, acceptedListCount } = input
  if (retreat.type !== 'he_phai') {
    throw new DomainError('INVALID_STATUS', 'Use giao doan finalize for a giao doan retreat')
  }
  if (!isValidStatusTransition(retreat.status, 'finalized')) {
    throw new DomainError('INVALID_STATUS', 'Retreat must be closed before finalize')
  }
  if (acceptedListCount < 1) {
    throw new DomainError('INVALID_STATUS', 'At least one org list must be accepted before finalize')
  }
}

/**
 * R21: giáo đoàn finalize when closed and no pending registrations.
 * No send / accept step.
 */
export function assertCanFinalizeGiaoDoan(input: {
  retreat: Pick<Retreat, 'type' | 'status'>
  hasPending: boolean
}): void {
  const { retreat, hasPending } = input
  if (retreat.type !== 'giao_doan') {
    throw new DomainError('INVALID_STATUS', 'Use he phai finalize for a he phai retreat')
  }
  if (!isValidStatusTransition(retreat.status, 'finalized')) {
    throw new DomainError('INVALID_STATUS', 'Retreat must be closed before finalize')
  }
  if (hasPending) {
    throw new DomainError('INVALID_STATUS', 'Retreat still has pending registrations')
  }
}

/**
 * R31 (direct input): room may be set on an approved or official registration
 * until the retreat is finished.
 */
export function assertCanSetRoom(input: {
  retreat: Pick<Retreat, 'status'>
  registrationStatus: string
  participation: string | null
}): void {
  const { retreat, registrationStatus, participation } = input
  if (retreat.status === 'finished') {
    throw new DomainError('INVALID_STATUS', 'Cannot set room after the retreat is finished')
  }
  if (registrationStatus === 'cancelled' || participation === 'withdrawn') {
    throw new DomainError('INVALID_STATUS', 'Cannot set room for a cancelled or withdrawn registration')
  }
  if (registrationStatus !== 'approved' && participation !== 'official') {
    throw new DomainError('INVALID_STATUS', 'Room can only be set for approved or official registrations')
  }
}
