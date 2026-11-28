import type { RegistrationListFilters } from '#/query/retreatRegistrationKeys'
import type {
  RegistrationListSort,
  RegistrationReviewStatus,
} from '#/repositories/retreatRegistrationRepo'

/** `default` is the standard order of R24 (no `sort` sent). */
export type RegistrationSortBy = RegistrationListSort | 'default'

export type RegistrationFilterState = {
  q: string
  orgUnitId: string | null
  status: RegistrationReviewStatus | null
  warningsOnly: boolean
  sortBy: RegistrationSortBy
  sortDir: 'asc' | 'desc'
}

export const INITIAL_REGISTRATION_FILTERS: RegistrationFilterState = {
  q: '',
  orgUnitId: null,
  status: null,
  warningsOnly: false,
  sortBy: 'default',
  sortDir: 'asc',
}

/** The request filters: only what is set, so equal filters share one query key. */
export function toListFilters(state: RegistrationFilterState): RegistrationListFilters {
  const q = state.q.trim()
  return {
    ...(q ? { q } : {}),
    ...(state.orgUnitId ? { orgUnitId: state.orgUnitId } : {}),
    ...(state.status ? { status: state.status } : {}),
    ...(state.warningsOnly ? { warningsOnly: true } : {}),
    ...(state.sortBy !== 'default' ? { sort: state.sortBy, sortDir: state.sortDir } : {}),
  }
}

/** Header click: ascending, then descending, then back to the standard order. */
export function nextSort(
  current: Pick<RegistrationFilterState, 'sortBy' | 'sortDir'>,
  column: RegistrationListSort,
): Pick<RegistrationFilterState, 'sortBy' | 'sortDir'> {
  if (current.sortBy !== column) return { sortBy: column, sortDir: 'asc' }
  if (current.sortDir === 'asc') return { sortBy: column, sortDir: 'desc' }
  return { sortBy: 'default', sortDir: 'asc' }
}
