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
