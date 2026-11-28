import type {
  AttendanceAssignment,
  AttendanceScanResult,
} from '#/domain/retreatAttendance'

type AssignmentsData = { items: AttendanceAssignment[] }

/** Copies the live present/total of a scan result into the cached scan header. */
export function applyAttendanceCounts(
  data: AssignmentsData | undefined,
  target: { retreatId: string; sessionId: string },
  result: Pick<AttendanceScanResult, 'presentCount' | 'totalCount'>,
): AssignmentsData | undefined {
  if (!data) return data
  return {
    ...data,
    items: data.items.map((assignment) =>
      assignment.retreatId !== target.retreatId
        ? assignment
        : {
            ...assignment,
            todaySessions: assignment.todaySessions.map((session) =>
              session.id !== target.sessionId
                ? session
                : {
                    ...session,
                    presentCount: result.presentCount,
                    totalCount: result.totalCount,
                  },
            ),
          },
    ),
  }
}
