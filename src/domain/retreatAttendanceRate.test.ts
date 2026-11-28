import { describe, expect, it } from 'vitest'
import { memberAttendanceRate, sessionAttendanceRate } from './retreatAttendanceRate'

describe('memberAttendanceRate', () => {
  it('divides present by elapsed sessions and ignores future ones (R42, R44)', () => {
    const sessions = [
      { id: 's1', elapsed: true },
      { id: 's2', elapsed: true },
      { id: 's3', elapsed: false },
    ]
    const records = [
      { registrationId: 'r1', sessionId: 's1', present: true },
      { registrationId: 'r1', sessionId: 's2', present: false },
      { registrationId: 'r1', sessionId: 's3', present: true },
    ]
    expect(memberAttendanceRate({ registrationId: 'r1', sessions, records })).toBe(0.5)
  })

  it('returns null when no elapsed sessions', () => {
    expect(
      memberAttendanceRate({
        registrationId: 'r1',
        sessions: [{ id: 's1', elapsed: false }],
        records: [],
      }),
    ).toBeNull()
  })
})

describe('sessionAttendanceRate', () => {
  it('excludes withdrawn from the denominator (R42)', () => {
    const registrations = [
      { id: 'a', participation: 'official' },
      { id: 'b', participation: 'withdrawn' },
      { id: 'c', participation: 'official' },
    ]
    const records = [
      { registrationId: 'a', sessionId: 's1', present: true },
      { registrationId: 'b', sessionId: 's1', present: true },
      { registrationId: 'c', sessionId: 's1', present: false },
    ]
    expect(sessionAttendanceRate({ sessionId: 's1', registrations, records })).toBe(0.5)
  })
})
