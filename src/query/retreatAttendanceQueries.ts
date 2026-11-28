import { queryOptions } from '@tanstack/react-query'
import { retreatAttendanceRepo } from '#/repositories/retreatAttendanceRepo'
import { retreatAttendanceKeys } from './retreatAttendanceKeys'

export function attendanceAssignmentsQuery() {
  return queryOptions({
    queryKey: retreatAttendanceKeys.assignments(),
    queryFn: () => retreatAttendanceRepo.myAssignments(),
    staleTime: 30_000,
  })
}

export function attendanceStatsQuery(retreatId: string, orgUnitId?: string | null) {
  return queryOptions({
    queryKey: retreatAttendanceKeys.stats(retreatId, orgUnitId),
    queryFn: () =>
      retreatAttendanceRepo.stats({
        retreatId,
        ...(orgUnitId ? { orgUnitId } : {}),
      }),
    staleTime: 15_000,
  })
}

export function attendanceSearchQuery(
  retreatId: string,
  sessionId: string,
  q: string,
) {
  return queryOptions({
    queryKey: retreatAttendanceKeys.search(retreatId, sessionId, q),
    queryFn: () => retreatAttendanceRepo.search({ retreatId, sessionId, q }),
    staleTime: 10_000,
  })
}
