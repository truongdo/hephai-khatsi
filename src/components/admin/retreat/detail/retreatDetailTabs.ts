import type { RetreatType } from '#/domain/retreat'

export type RetreatDetailTabKey =
  | 'registrations'
  | 'summary'
  | 'cards'
  | 'attendance'
  | 'finish'

/**
 * Tabs of the retreat detail shell. "Tổng hợp" (the lists giáo đoàn send up)
 * only exists on a hệ phái retreat and only for hệ phái users.
 */
export function visibleRetreatTabs(input: {
  retreatType: RetreatType
  isHePhaiScoped: boolean
}): RetreatDetailTabKey[] {
  const showSummary = input.retreatType === 'he_phai' && input.isHePhaiScoped
  return [
    'registrations',
    ...(showSummary ? (['summary'] as const) : []),
    'cards',
    'attendance',
    'finish',
  ]
}
