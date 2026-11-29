export const retreatAttendanceKeys = {
  all: ['retreat-attendance'] as const,
  assignments: () => [...retreatAttendanceKeys.all, 'assignments'] as const,
  stats: (retreatId: string, orgUnitId?: string | null) =>
    [...retreatAttendanceKeys.all, 'stats', retreatId, orgUnitId ?? null] as const,
  search: (retreatId: string, sessionId: string, q: string) =>
    [...retreatAttendanceKeys.all, 'search', retreatId, sessionId, q] as const,
}
