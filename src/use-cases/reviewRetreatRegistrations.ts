import { canManageRetreats, type AuthClaims } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import {
  normalizeRejectionReason,
  type RetreatRegistration,
} from '#/domain/retreatRegistration'
import {
  retreatRegistrationRepo,
  type RegistrationReviewStatus,
  type RetreatRegistrationStore,
} from '#/repositories/retreatRegistrationRepo'

export type ReviewRetreatRegistrationsInput = {
  claims: AuthClaims
  ids: string[]
  /** `pending` resets a decision (R15). */
  status: RegistrationReviewStatus
  rejectionReason?: string | null
}

/**
 * Approves, rejects or resets registrations in one request. Which org parts
 * the caller may review and whether their list is already sent are the
 * Worker's call (`FORBIDDEN` / `INVALID_STATUS`); the updated records come back.
 */
export async function reviewRetreatRegistrations(
  input: ReviewRetreatRegistrationsInput,
  deps: { registrationStore?: Pick<RetreatRegistrationStore, 'review'> } = {},
): Promise<RetreatRegistration[]> {
  if (input.ids.length === 0) {
    throw new DomainError('INVALID_INPUT', 'No registration ids provided')
  }
  if (!canManageRetreats(input.claims)) {
    throw new DomainError('FORBIDDEN', 'Cannot manage retreats')
  }

  const registrationStore = deps.registrationStore ?? retreatRegistrationRepo
  return registrationStore.review({
    ids: input.ids,
    status: input.status,
    rejectionReason:
      input.status === 'rejected' ? normalizeRejectionReason(input.rejectionReason) : null,
  })
}
