import { describe, expect, it } from 'vitest'
import { visibleRetreatTabs } from './retreatDetailTabs'

describe('visibleRetreatTabs', () => {
  it('shows tổng hợp only for a hệ phái retreat seen by hệ phái scope', () => {
    expect(visibleRetreatTabs({ retreatType: 'he_phai', isHePhaiScoped: true })).toEqual([
      'registrations',
      'summary',
      'cards',
      'attendance',
      'finish',
    ])
  })

  it('hides tổng hợp from giáo đoàn users on a hệ phái retreat', () => {
    expect(visibleRetreatTabs({ retreatType: 'he_phai', isHePhaiScoped: false })).toEqual([
      'registrations',
      'cards',
      'attendance',
      'finish',
    ])
  })

  it('hides tổng hợp on a giáo đoàn retreat even for hệ phái scope', () => {
    expect(visibleRetreatTabs({ retreatType: 'giao_doan', isHePhaiScoped: true })).not.toContain(
      'summary',
    )
  })
})
