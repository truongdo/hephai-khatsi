import {
  publicRetreatRepo,
  type MemberSessionGrant,
  type MemberSessionVerifyInput,
  type PublicRetreatStore,
} from '#/repositories/publicRetreatRepo'
import { setMemberSession } from './memberSessionStorage'

/** Step 2 of member sign-in: phone + CCCD + birth date; keeps the session for the tab. */
export async function verifyMemberSession(
  input: MemberSessionVerifyInput,
  store: Pick<PublicRetreatStore, 'verifySession'> = publicRetreatRepo,
): Promise<MemberSessionGrant> {
  const session = await store.verifySession(input)
  setMemberSession(session)
  return session
}
