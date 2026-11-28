import type {
  AttendanceAssignment,
  AttendanceScanResult,
  AttendanceSearchHit,
  AttendanceStats,
  RetreatAttendance,
} from '#/domain/retreatAttendance'
import { d1RetreatAttendanceRepo } from '#/repositories/d1/retreatAttendanceRepo'

export type RetreatAttendanceStore = {
  myAssignments: () => Promise<{ items: AttendanceAssignment[] }>
  scan: (input: {
    retreatId: string
    sessionId: string
    qrToken: string
  }) => Promise<AttendanceScanResult>
  search: (input: {
    retreatId: string
    sessionId: string
    q: string
  }) => Promise<{ items: AttendanceSearchHit[] }>
  mark: (input: {
    retreatId: string
    sessionId: string
    registrationId: string
  }) => Promise<AttendanceScanResult>
  set: (input: {
    retreatId: string
    sessionId: string
    registrationId: string
    present: boolean
  }) => Promise<RetreatAttendance>
  stats: (input: {
    retreatId: string
    orgUnitId?: string
  }) => Promise<AttendanceStats>
}

export const retreatAttendanceRepo: RetreatAttendanceStore = d1RetreatAttendanceRepo
