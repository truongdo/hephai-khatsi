import {
  publicRetreatRepo,
  type MyRetreatListItem,
  type PublicRetreatStore,
} from '#/repositories/publicRetreatRepo'

/** The signed-in member's registrations with their retreat summaries (one request). */
export function listMyRetreats(
  sessionToken: string,
  store: Pick<PublicRetreatStore, 'listMine'> = publicRetreatRepo,
): Promise<MyRetreatListItem[]> {
  return store.listMine(sessionToken)
}
