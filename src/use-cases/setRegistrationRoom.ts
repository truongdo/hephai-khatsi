import { canManageRetreats, type AuthClaims } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import { retreatOrgListRepo, type RetreatOrgListStore } from '#/repositories/retreatOrgListRepo'

/**
 * Sets or clears a registration's room (R31); blank clears it. Which org part
 * the caller may touch and whether the registration can have a room is the
 * Worker's call (`FORBIDDEN` / `INVALID_STATUS`); the updated record comes back.
 */
export async function setRegistrationRoom(
  input: { claims: AuthClaims; id: string; room: string },
  deps: { orgListStore?: Pick<RetreatOrgListStore, 'setRoom'> } = {},
): Promise<RetreatRegistration> {
  if (!canManageRetreats(input.claims)) {
    throw new DomainError('FORBIDDEN', 'Cannot manage retreats')
  }
  const store = deps.orgListStore ?? retreatOrgListRepo
  return store.setRoom({ id: input.id, room: input.room.trim() || null })
}
