import { describe, expect, it } from 'vitest'
import type { AttendanceAssignment, AttendanceSessionSummary } from '#/domain/retreatAttendance'
import { applyAttendanceCounts } from './applyAttendanceCounts'

function session(id: string, presentCount: number): AttendanceSessionSummary {
  return {
    id,
    date: '2027-01-05',
    buoi: 'sang',
    startTime: '07:00',
    endTime: '09:00',
    noiDung: '',
    presentCount,
    totalCount: 10,
    rate: null,
    elapsed: true,
  }
}

function assignment(retreatId: string): AttendanceAssignment {
  return {
    retreatId,
    name: retreatId,
    status: 'finalized',
    thoiGianBatDau: '',
    thoiGianKetThuc: '',
    diaDiem: '',
    todaySessions: [session('s1', 1), session('s2', 2)],
    currentSessionId: 's1',
  }
}

describe('applyAttendanceCounts', () => {
  it('updates only the scanned session of the scanned retreat', () => {
    const data = { items: [assignment('r1'), assignment('r2')] }
    const next = applyAttendanceCounts(
      data,
      { retreatId: 'r1', sessionId: 's1' },
      { presentCount: 5, totalCount: 12 },
    )
    expect(next?.items[0].todaySessions.map((s) => [s.presentCount, s.totalCount])).toEqual([
      [5, 12],
      [2, 10],
    ])
    expect(next?.items[1]).toBe(data.items[1])
  })

  it('keeps an empty cache empty', () => {
    expect(
      applyAttendanceCounts(undefined, { retreatId: 'r1', sessionId: 's1' }, { presentCount: 1, totalCount: 1 }),
    ).toBeUndefined()
  })
})
