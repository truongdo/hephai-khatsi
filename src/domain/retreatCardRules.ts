import { DomainError } from './errors'
import type { RegistrationParticipation } from './retreatRegistration'
import type { RetreatStatus } from './retreat'

/**
 * R16 / R33: withdraw or reissue only while the retreat is finalized (after
 * chốt, before kết thúc) and the person is still on the official list.
 */
export function assertCanManageOfficialCard(input: {
  retreatStatus: RetreatStatus
  participation: RegistrationParticipation | null
}): void {
  if (input.retreatStatus !== 'finalized') {
    throw new DomainError('INVALID_STATUS', 'Cards can only be managed while the retreat is finalized')
  }
  if (input.participation !== 'official') {
    throw new DomainError('INVALID_STATUS', 'Registration is not on the official list')
  }
}

/** R16: withdraw requires a non-empty reason. */
export function assertWithdrawReason(reason: string): string {
  const trimmed = reason.trim()
  if (!trimmed) {
    throw new DomainError('INVALID_INPUT', 'Withdraw reason is required')
  }
  return trimmed
}

/**
 * R35 / AC29: electronic card is shown from finalize until finish, only for
 * official participants who still hold a QR token.
 */
export function canShowElectronicCard(input: {
  retreatStatus: RetreatStatus
  participation: RegistrationParticipation | null
  qrToken: string | null
}): boolean {
  return (
    input.retreatStatus === 'finalized' &&
    input.participation === 'official' &&
    input.qrToken != null &&
    input.qrToken.length > 0
  )
}
