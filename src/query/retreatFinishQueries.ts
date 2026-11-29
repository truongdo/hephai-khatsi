import { queryOptions } from '@tanstack/react-query'
import { retreatFinishRepo } from '#/repositories/retreatFinishRepo'
import { retreatFinishKeys } from './retreatFinishKeys'

/** Counts for the confirmation: always read fresh, attendance can change until the click. */
export function finishPreviewQuery(retreatId: string) {
  return queryOptions({
    queryKey: retreatFinishKeys.preview(retreatId),
    queryFn: () => retreatFinishRepo.preview({ retreatId }),
    staleTime: 0,
    gcTime: 0,
  })
}

/** A finished retreat never changes (R49), so its summary can stay fresh for long. */
export function finishSummaryQuery(retreatId: string) {
  return queryOptions({
    queryKey: retreatFinishKeys.summary(retreatId),
    queryFn: () => retreatFinishRepo.summary({ retreatId }),
    staleTime: 5 * 60_000,
  })
}

/** History is written once on finish; a member can be edited long after. */
export function memberRetreatHistoryQuery(memberId: string) {
  return queryOptions({
    queryKey: retreatFinishKeys.memberHistory(memberId),
    queryFn: () => retreatFinishRepo.historyByMember({ memberId }),
    staleTime: 60_000,
  })
}
