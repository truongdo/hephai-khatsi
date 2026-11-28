import { canManageRetreats, type AuthClaims } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import { assertWithdrawReason } from '#/domain/retreatCardRules'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import {
  retreatCardRepo,
  type RetreatCardStore,
} from '#/repositories/retreatCardRepo'

/**
 * R16: withdraw an official attendee (clears QR, excludes from rates /
 * certificates). Org-part and finalized checks stay on the Worker.
 */
export async function withdrawRetreatAttendee(
  input: { claims: AuthClaims; id: string; reason: string },
  deps: { store?: Pick<RetreatCardStore, 'withdraw'> } = {},
): Promise<RetreatRegistration> {
  if (!canManageRetreats(input.claims)) {
    throw new DomainError('FORBIDDEN', 'Cannot manage retreats')
  }
  const reason = assertWithdrawReason(input.reason)
  const store = deps.store ?? retreatCardRepo
  return store.withdraw({ id: input.id, reason })
}
