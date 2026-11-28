import type { AuthClaims } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import type { RetreatOrgList } from '#/domain/retreatOrgList'
import { canActOnOrgList } from '#/domain/retreatOrgListAccess'
import { retreatOrgListRepo, type RetreatOrgListStore } from '#/repositories/retreatOrgListRepo'

/**
 * Sends an org unit's official list up (R18). Whether the retreat is closed and
 * the list has registrations and none pending is the Worker's call
 * (`INVALID_STATUS`); the updated list comes back.
 */
export async function sendRetreatOrgList(
  input: { claims: AuthClaims; retreatId: string; orgUnitId: string },
  deps: { orgListStore?: Pick<RetreatOrgListStore, 'send'> } = {},
): Promise<RetreatOrgList> {
  if (!canActOnOrgList(input.claims, input.orgUnitId)) {
    throw new DomainError('FORBIDDEN', 'Cannot send this org unit list')
  }
  const store = deps.orgListStore ?? retreatOrgListRepo
  return store.send({ retreatId: input.retreatId, orgUnitId: input.orgUnitId })
}
