import {
  publicRetreatRepo,
  type MemberSessionStartOutcome,
  type PublicRetreatStore,
} from '#/repositories/publicRetreatRepo'

/** Step 1 of member sign-in: does a member own this phone number? */
export function startMemberSession(
  phone: string,
  store: Pick<PublicRetreatStore, 'startSession'> = publicRetreatRepo,
): Promise<MemberSessionStartOutcome> {
  return store.startSession(phone)
}
