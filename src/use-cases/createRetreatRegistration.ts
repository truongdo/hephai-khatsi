import { canManageRetreats, type AuthClaims } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import type { Retreat } from '#/domain/retreat'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import { validateExtraAnswers } from '#/domain/retreatRegistrationRules'
import {
  retreatRegistrationRepo,
  type RegistrationAnswers,
  type RetreatRegistrationStore,
} from '#/repositories/retreatRegistrationRepo'

export type CreateRetreatRegistrationInput = {
  claims: AuthClaims | null
  retreat: Pick<Retreat, 'id' | 'extraFields'>
  memberId: string
  extraAnswers: RegistrationAnswers
}

/**
 * Staff proxy registration (R11). The Worker owns the rules that need data
 * (retreat open, scope, org list lock, duplicates); only the answers are
 * checked here so a bad one is reported before the request.
 */
export async function createRetreatRegistration(
  input: CreateRetreatRegistrationInput,
  deps: { registrationStore?: Pick<RetreatRegistrationStore, 'create'> } = {},
): Promise<RetreatRegistration> {
  if (!input.claims) {
    throw new DomainError('UNAUTHORIZED', 'Proxy registration requires authentication')
  }
  if (!canManageRetreats(input.claims)) {
    throw new DomainError('FORBIDDEN', 'Cannot manage retreats')
  }
  validateExtraAnswers(input.retreat.extraFields, input.extraAnswers)

  const registrationStore = deps.registrationStore ?? retreatRegistrationRepo
  return registrationStore.create({
    retreatId: input.retreat.id,
    memberId: input.memberId,
    extraAnswers: input.extraAnswers,
  })
}
