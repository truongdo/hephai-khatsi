import type { AuthClaims } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import type { RetreatOrgList } from '#/domain/retreatOrgList'
import { canDecideOrgLists } from '#/domain/retreatOrgListAccess'
import { retreatOrgListRepo, type RetreatOrgListStore } from '#/repositories/retreatOrgListRepo'

/** Hệ phái accepts a sent list (R19); the Worker checks the list is `da_gui`. */
export async function acceptRetreatOrgList(
  input: { claims: AuthClaims; retreatId: string; orgUnitId: string },
  deps: { orgListStore?: Pick<RetreatOrgListStore, 'accept'> } = {},
): Promise<RetreatOrgList> {
  if (!canDecideOrgLists(input.claims)) {
    throw new DomainError('FORBIDDEN', 'Only he phai can accept an org list')
  }
  const store = deps.orgListStore ?? retreatOrgListRepo
  return store.accept({ retreatId: input.retreatId, orgUnitId: input.orgUnitId })
}
