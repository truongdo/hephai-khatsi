import type { AuthClaims } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import type { Retreat } from '#/domain/retreat'
import { canFinishRetreat } from '#/domain/retreatFinishAccess'
import { retreatFinishRepo, type RetreatFinishStore } from '#/repositories/retreatFinishRepo'

/**
 * Finishes the retreat (R43): the Worker computes rates, history and
 * certificates in one batch and returns the finished retreat.
 */
export async function finishRetreat(
  input: { claims: AuthClaims; retreat: Pick<Retreat, 'id' | 'type' | 'orgUnitId' | 'status'> },
  deps: { finishStore?: Pick<RetreatFinishStore, 'finish'> } = {},
): Promise<{ retreat: Retreat }> {
  if (!canFinishRetreat(input.claims, input.retreat)) {
    throw new DomainError('FORBIDDEN', 'Cannot finish this retreat')
  }
  const store = deps.finishStore ?? retreatFinishRepo
  return store.finish({ retreatId: input.retreat.id })
}
