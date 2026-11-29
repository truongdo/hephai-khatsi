import type { ListRegistrationsInput } from '#/repositories/retreatRegistrationRepo'
import { adminKeys } from './adminKeys'

/** The filters and sort a registrations list depends on; paging is the infinite query's. */
export type RegistrationListFilters = Omit<ListRegistrationsInput, 'retreatId' | 'cursor' | 'limit'>

export const retreatRegistrationKeys = {
  /** Every registrations query of one retreat: invalidate this after a write. */
  all: (retreatId: string) => [...adminKeys.all, 'retreatRegistrations', retreatId] as const,
  /** Every registrations list of one retreat, whatever its filters (patch rows in the cache). */
  lists: (retreatId: string) => [...retreatRegistrationKeys.all(retreatId), 'list'] as const,
  list: (retreatId: string, filters: RegistrationListFilters) =>
    [...retreatRegistrationKeys.lists(retreatId), filters] as const,
  memberSearch: (retreatId: string, q: string) =>
    [...retreatRegistrationKeys.all(retreatId), 'memberSearch', q] as const,
}
