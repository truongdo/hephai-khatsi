import type { RetreatSessionBuoi } from './retreatSession'

export type AttendanceMethod = 'qr' | 'name' | 'manual'

export type RetreatAttendance = {
  id: string
  retreatId: string
  sessionId: string
  registrationId: string
  present: boolean
  method: AttendanceMethod
  recordedBy: string
  recordedAt: string
}

/** Lean session card for the scan page / stats tables. */
export type AttendanceSessionSummary = {
  id: string
  date: string
  buoi: RetreatSessionBuoi
  startTime: string
  endTime: string
  noiDung: string
  presentCount: number
  totalCount: number
  /** Present / official (withdrawn excluded); null when total is 0. */
  rate: number | null
  elapsed: boolean
}

export type AttendanceAssignment = {
  retreatId: string
  name: string
  status: string
  thoiGianBatDau: string
  thoiGianKetThuc: string
  diaDiem: string
  /** Today's sessions (GMT+7), with live present/total for the scan header. */
  todaySessions: AttendanceSessionSummary[]
  /** Auto-picked session id per R38, or null when none is active. */
  currentSessionId: string | null
}

export type AttendanceScanStatus =
  | 'recorded'
  | 'already'
  | 'invalid'
  | 'withdrawn'
  | 'not_in_retreat'

export type AttendanceScanMember = {
  registrationId: string
  phapDanh: string | null
  theDanh: string | null
  sanghaType: string
  giaoPhamHePhaiRank: string | null
  orgUnitName: string
}

export type AttendanceScanResult = {
  status: AttendanceScanStatus
  member: AttendanceScanMember | null
  recordedAt: string | null
  /** When status is `already`, the earlier present timestamp. */
  alreadyAt: string | null
  presentCount: number
  totalCount: number
}

export type AttendanceSearchHit = {
  registrationId: string
  phapDanh: string | null
  theDanh: string | null
  sanghaType: string
  giaoPhamHePhaiRank: string | null
  orgUnitName: string
  present: boolean
  recordedAt: string | null
}

export type AttendanceAbsentMember = {
  registrationId: string
  phapDanh: string | null
  theDanh: string | null
  sanghaType: string
  giaoPhamHePhaiRank: string | null
  orgUnitName: string
}

export type AttendanceMemberStat = {
  registrationId: string
  phapDanh: string | null
  theDanh: string | null
  sanghaType: string
  giaoPhamHePhaiRank: string | null
  orgUnitId: string
  orgUnitName: string
  presentCount: number
  elapsedCount: number
  rate: number | null
  /** sessionId → present (only elapsed sessions with a row, or false if absent). */
  bySession: Record<string, boolean>
}

export type AttendanceStats = {
  officialCount: number
  elapsedSessionCount: number
  totalSessionCount: number
  /** Mean of member rates among official (non-withdrawn); null when none. */
  averageRate: number | null
  /** Official members whose rate is below 0.8 (only when they have elapsed sessions). */
  belowThresholdCount: number
  sessions: AttendanceSessionSummary[]
  members: AttendanceMemberStat[]
  /** Absent list keyed by session id (official, not present). */
  absentBySession: Record<string, AttendanceAbsentMember[]>
}
