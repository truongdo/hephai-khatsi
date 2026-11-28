/**
 * R42 / R44: attendance rates.
 * - Per member: present sessions / eligible sessions (withdrawn excluded from
 *   both sides of session rates; future sessions excluded from the denominator).
 * - Per session: present / official attendees (not withdrawn).
 */

export type AttendanceRateSession = {
  id: string
  /** True when the session has already started / ended relative to `now` (or finish). */
  elapsed: boolean
}

export type AttendanceRateRegistration = {
  id: string
  /** `withdrawn` are excluded from rates. */
  participation: string | null
}

export type AttendanceRateRecord = {
  registrationId: string
  sessionId: string
  present: boolean
}

export function memberAttendanceRate(input: {
  registrationId: string
  sessions: AttendanceRateSession[]
  records: AttendanceRateRecord[]
}): number | null {
  const elapsed = input.sessions.filter((s) => s.elapsed)
  if (elapsed.length === 0) return null
  const present = elapsed.filter((session) =>
    input.records.some(
      (r) =>
        r.sessionId === session.id &&
        r.registrationId === input.registrationId &&
        r.present,
    ),
  ).length
  return present / elapsed.length
}

export function sessionAttendanceRate(input: {
  sessionId: string
  registrations: AttendanceRateRegistration[]
  records: AttendanceRateRecord[]
}): number | null {
  const official = input.registrations.filter((r) => r.participation !== 'withdrawn')
  if (official.length === 0) return null
  const present = official.filter((reg) =>
    input.records.some(
      (r) => r.sessionId === input.sessionId && r.registrationId === reg.id && r.present,
    ),
  ).length
  return present / official.length
}
