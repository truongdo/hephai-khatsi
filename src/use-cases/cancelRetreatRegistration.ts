import { canManageRetreats, type AuthClaims } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import {
  retreatRegistrationRepo,
  type RetreatRegistrationStore,
} from '#/repositories/retreatRegistrationRepo'

/**
 * Staff cancels one registration (R14); the member may register again. The
 * Worker checks the org part and that its list is not sent yet.
 */
export async function cancelRetreatRegistration(
  input: { claims: AuthClaims; id: string },
  deps: { registrationStore?: Pick<RetreatRegistrationStore, 'cancel'> } = {},
): Promise<RetreatRegistration> {
  if (!canManageRetreats(input.claims)) {
    throw new DomainError('FORBIDDEN', 'Cannot manage retreats')
  }
  const registrationStore = deps.registrationStore ?? retreatRegistrationRepo
  return registrationStore.cancel(input.id)
}
