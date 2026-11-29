import type { RetreatRegistration } from '#/domain/retreatRegistration'
import { publicRetreatRepo, type PublicRetreatStore } from '#/repositories/publicRetreatRepo'

/** Cancels a pending registration of the signed-in member. */
export function cancelMyRetreat(
  input: { sessionToken: string; registrationId: string },
  store: Pick<PublicRetreatStore, 'cancel'> = publicRetreatRepo,
): Promise<RetreatRegistration> {
  return store.cancel(input)
}
