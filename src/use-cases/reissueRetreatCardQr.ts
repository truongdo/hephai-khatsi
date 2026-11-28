import { canManageRetreats, type AuthClaims } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import type { RetreatCardAttendee } from '#/domain/retreatCard'
import {
  retreatCardRepo,
  type RetreatCardStore,
} from '#/repositories/retreatCardRepo'

/**
 * R33: issue a new attendance QR; the previous token stops working on scan.
 * Org-part and finalized checks stay on the Worker.
 */
export async function reissueRetreatCardQr(
  input: { claims: AuthClaims; id: string },
  deps: { store?: Pick<RetreatCardStore, 'reissueQr'> } = {},
): Promise<RetreatCardAttendee> {
  if (!canManageRetreats(input.claims)) {
    throw new DomainError('FORBIDDEN', 'Cannot manage retreats')
  }
  const store = deps.store ?? retreatCardRepo
  return store.reissueQr({ id: input.id })
}
