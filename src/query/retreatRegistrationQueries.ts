import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import {
  retreatRegistrationRepo,
  type RegistrationListItem,
  type RegistrationStats,
} from '#/repositories/retreatRegistrationRepo'
import {
  retreatRegistrationKeys,
  type RegistrationListFilters,
} from './retreatRegistrationKeys'

const LIST_PAGE_SIZE = 50
export const MEMBER_SEARCH_MIN_LENGTH = 2

export type RegistrationListView = {
  items: RegistrationListItem[]
  /** Registration ids of `items`, in order (the selection hook's key). */
  ids: string[]
  /** Counts from the first page (later pages omit the aggregate). */
  stats: RegistrationStats | null
}

// Module-level so Query keeps the result's identity while the pages are unchanged.
function selectRegistrationListView(data: {
  pages: { items: RegistrationListItem[]; stats: RegistrationStats | null }[]
}): RegistrationListView {
  const items = data.pages.flatMap((page) => page.items)
  return {
    items,
    ids: items.map((item) => item.registration.id),
    stats: data.pages[0]?.stats ?? null,
  }
}

/** One request per page: rows, member and org unit data, warnings and stats together. */
export function retreatRegistrationsQuery(retreatId: string, filters: RegistrationListFilters) {
  return infiniteQueryOptions({
    queryKey: retreatRegistrationKeys.list(retreatId, filters),
    queryFn: ({ pageParam }) =>
      retreatRegistrationRepo.list({
        ...filters,
        retreatId,
        limit: LIST_PAGE_SIZE,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    select: selectRegistrationListView,
    // Keep the rows on screen while a filter or sort of the same retreat loads.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === retreatId ? previous : undefined,
    staleTime: 30_000,
  })
}

/** Proxy modal search; the Worker scopes it to the org units the caller may act on. */
export function registrationMemberSearchQuery(retreatId: string, q: string) {
  return queryOptions({
    queryKey: retreatRegistrationKeys.memberSearch(retreatId, q),
    queryFn: () => retreatRegistrationRepo.searchMembers({ retreatId, q }),
    enabled: q.length >= MEMBER_SEARCH_MIN_LENGTH,
    staleTime: 30_000,
  })
}
