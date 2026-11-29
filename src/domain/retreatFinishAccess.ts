import type { AuthClaims } from './authClaims'
import type { Retreat } from './retreat'
import { canFinalizeRetreat } from './retreatOrgListAccess'

/**
 * Client-side mirror of the Worker's `canManageRetreat` (R2, R43): only the
 * organizer finishes a retreat, and only from `finalized`. The Worker decides.
 */
export function canFinishRetreat(
  claims: AuthClaims,
  retreat: Pick<Retreat, 'type' | 'orgUnitId' | 'status'>,
): boolean {
  return retreat.status === 'finalized' && canFinalizeRetreat(claims, retreat)
}
