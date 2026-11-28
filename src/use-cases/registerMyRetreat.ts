import type { RetreatRegistration } from '#/domain/retreatRegistration'
import { publicRetreatRepo, type PublicRetreatStore } from '#/repositories/publicRetreatRepo'

export type RegisterMyRetreatInput = {
  sessionToken: string
  retreatId: string
  extraAnswers: RetreatRegistration['extraAnswers']
}

/** Self registration of the signed-in member (rules are enforced by the Worker). */
export function registerMyRetreat(
  input: RegisterMyRetreatInput,
  store: Pick<PublicRetreatStore, 'register'> = publicRetreatRepo,
): Promise<RetreatRegistration> {
  return store.register(input)
}
