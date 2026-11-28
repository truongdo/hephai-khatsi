import { describe, expect, it } from 'vitest'
import {
  INITIAL_REGISTRATION_FILTERS,
  nextSort,
  toListFilters,
} from './registrationFilters'

describe('toListFilters', () => {
  it('sends nothing for the initial state', () => {
    expect(toListFilters(INITIAL_REGISTRATION_FILTERS)).toEqual({})
  })

  it('sends only what is set, with the search trimmed', () => {
    expect(
      toListFilters({
        q: '  Giác  ',
        orgUnitId: 'gd-i',
        status: 'pending',
        warningsOnly: true,
        sortBy: 'haLap',
        sortDir: 'desc',
      }),
    ).toEqual({
      q: 'Giác',
      orgUnitId: 'gd-i',
      status: 'pending',
      warningsOnly: true,
      sort: 'haLap',
      sortDir: 'desc',
    })
  })

  it('drops a blank search and the sort direction of the standard order', () => {
    expect(
      toListFilters({ ...INITIAL_REGISTRATION_FILTERS, q: '   ', sortDir: 'desc' }),
    ).toEqual({})
  })
})

describe('nextSort', () => {
  it('cycles a column ascending, descending, then back to the standard order', () => {
    const asc = nextSort({ sortBy: 'default', sortDir: 'asc' }, 'phapDanh')
    expect(asc).toEqual({ sortBy: 'phapDanh', sortDir: 'asc' })
    const desc = nextSort(asc, 'phapDanh')
    expect(desc).toEqual({ sortBy: 'phapDanh', sortDir: 'desc' })
    expect(nextSort(desc, 'phapDanh')).toEqual({ sortBy: 'default', sortDir: 'asc' })
  })

  it('starts another column ascending', () => {
    expect(nextSort({ sortBy: 'phapDanh', sortDir: 'desc' }, 'haLap')).toEqual({
      sortBy: 'haLap',
      sortDir: 'asc',
    })
  })
})
