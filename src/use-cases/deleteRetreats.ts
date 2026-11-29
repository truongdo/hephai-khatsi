import { canManageRetreats, type AuthClaims } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import { retreatRepo, type RetreatStore } from '#/repositories/retreatRepo'

/** Deletes draft retreats in one request; the Worker refuses the whole batch if any is not deletable. */
export async function deleteRetreats(
  claims: AuthClaims,
  ids: string[],
  store: RetreatStore = retreatRepo,
): Promise<void> {
  if (!canManageRetreats(claims)) {
    throw new DomainError('FORBIDDEN', 'Cannot manage retreats')
  }
  if (ids.length === 0) return
  await store.deleteMany(ids)
}
