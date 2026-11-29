import type { AuthClaims } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import type { RetreatOrgList } from '#/domain/retreatOrgList'
import { canDecideOrgLists } from '#/domain/retreatOrgListAccess'
import { retreatOrgListRepo, type RetreatOrgListStore } from '#/repositories/retreatOrgListRepo'

/** Hệ phái returns a sent or accepted list with a required note (R19). */
export async function returnRetreatOrgList(
  input: { claims: AuthClaims; retreatId: string; orgUnitId: string; note: string },
  deps: { orgListStore?: Pick<RetreatOrgListStore, 'returnList'> } = {},
): Promise<RetreatOrgList> {
  if (!canDecideOrgLists(input.claims)) {
    throw new DomainError('FORBIDDEN', 'Only he phai can return an org list')
  }
  const note = input.note.trim()
  if (!note) {
    throw new DomainError('INVALID_INPUT', 'Return note is required')
  }
  const store = deps.orgListStore ?? retreatOrgListRepo
  return store.returnList({ retreatId: input.retreatId, orgUnitId: input.orgUnitId, note })
}
