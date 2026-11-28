import { publicRetreatRepo, type PublicRetreatStore } from '#/repositories/publicRetreatRepo'
import { clearMemberSession, getMemberSession } from './memberSessionStorage'

/** Signs out: revokes the session on the Worker, and always forgets it locally. */
export async function endMemberSession(
  store: Pick<PublicRetreatStore, 'endSession'> = publicRetreatRepo,
): Promise<void> {
  const session = getMemberSession()
  clearMemberSession()
  if (session) await store.endSession(session.sessionToken)
}
