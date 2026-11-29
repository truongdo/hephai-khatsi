import type { AuthClaims } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import type { Retreat } from '#/domain/retreat'
import { canFinalizeRetreat } from '#/domain/retreatOrgListAccess'
import {
  retreatOrgListRepo,
  type FinalizeResult,
  type RetreatOrgListStore,
} from '#/repositories/retreatOrgListRepo'

/**
 * Finalizes the attendee list (R20 hệ phái, R21 giáo đoàn). The Worker checks
 * the retreat is closed and that a list is accepted / nothing is pending.
 */
export async function finalizeRetreat(
  input: { claims: AuthClaims; retreat: Pick<Retreat, 'id' | 'type' | 'orgUnitId'> },
  deps: { orgListStore?: Pick<RetreatOrgListStore, 'finalize'> } = {},
): Promise<FinalizeResult> {
  if (!canFinalizeRetreat(input.claims, input.retreat)) {
    throw new DomainError('FORBIDDEN', 'Cannot finalize this retreat')
  }
  const store = deps.orgListStore ?? retreatOrgListRepo
  return store.finalize({ retreatId: input.retreat.id })
}
