import { describe, expect, it } from 'vitest'
import { gmt7DateToIso } from './gmt7Date'
import {
  editableRetreatFields,
  isValidStatusTransition,
  retreatDisplayStatus,
  STATUS_TRANSITIONS,
} from './retreatLifecycle'
import type { Retreat } from './retreat'

const base = {
  thoiGianBatDau: gmt7DateToIso('2026-08-01', 'start'),
  thoiGianKetThuc: gmt7DateToIso('2026-08-07', 'end'),
} as Pick<Retreat, 'thoiGianBatDau' | 'thoiGianKetThuc'>

describe('STATUS_TRANSITIONS', () => {
  it('allows the section-4 edges only', () => {
    expect(STATUS_TRANSITIONS).toEqual([
      ['draft', 'open'],
      ['open', 'closed'],
      ['closed', 'open'],
      ['closed', 'finalized'],
      ['finalized', 'finished'],
    ])
    expect(isValidStatusTransition('finalized', 'closed')).toBe(false)
    expect(isValidStatusTransition('finished', 'draft')).toBe(false)
  })
})

describe('retreatDisplayStatus', () => {
  it('returns ongoing for finalized retreats within start..end in GMT+7 (section 4)', () => {
    expect(
      retreatDisplayStatus({ ...base, status: 'finalized' }, '2026-08-03'),
    ).toBe('ongoing')
    expect(
      retreatDisplayStatus({ ...base, status: 'finalized' }, '2026-08-01'),
    ).toBe('ongoing')
    expect(
      retreatDisplayStatus({ ...base, status: 'finalized' }, '2026-07-31'),
    ).toBe('finalized')
    expect(
      retreatDisplayStatus({ ...base, status: 'open' }, '2026-08-03'),
    ).toBe('open')
  })
})

describe('editableRetreatFields', () => {
  it('matches R5 groups', () => {
    expect(editableRetreatFields('draft')).toBe('all')
    expect(editableRetreatFields('open')).toBe('all')
    expect(editableRetreatFields('closed')).toBe('all')
    expect(editableRetreatFields('finalized')).toBe('finalizedSubset')
    expect(editableRetreatFields('finished')).toBe('none')
  })
})
