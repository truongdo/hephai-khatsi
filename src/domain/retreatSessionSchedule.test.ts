import { describe, expect, it } from 'vitest'
import { DomainError } from './errors'
import {
  assertSessionSchedule,
  buildQuickSessions,
  eachGmt7DateInclusive,
  findSessionScheduleIssues,
} from './retreatSessionSchedule'

describe('eachGmt7DateInclusive', () => {
  it('lists every day in range', () => {
    expect(eachGmt7DateInclusive('2026-01-05', '2026-01-07')).toEqual([
      '2026-01-05',
      '2026-01-06',
      '2026-01-07',
    ])
  })
})

describe('buildQuickSessions', () => {
  it('creates sang/chieu/toi for every day (AC4)', () => {
    const sessions = buildQuickSessions('2026-01-05', '2026-01-06')
    expect(sessions).toHaveLength(6)
    expect(sessions.filter((s) => s.date === '2026-01-05').map((s) => s.buoi)).toEqual([
      'sang',
      'chieu',
      'toi',
    ])
    expect(sessions[0]).toMatchObject({ startTime: '07:00', endTime: '11:00' })
  })
})

describe('findSessionScheduleIssues', () => {
  it('accepts non-overlapping sessions inside the retreat', () => {
    expect(
      findSessionScheduleIssues(
        [
          { date: '2026-01-05', buoi: 'sang', startTime: '07:00', endTime: '11:00' },
          { date: '2026-01-05', buoi: 'chieu', startTime: '14:00', endTime: '17:00' },
        ],
        '2026-01-05',
        '2026-01-07',
      ),
    ).toEqual([])
  })

  it('rejects sessions outside retreat dates (AC4)', () => {
    expect(
      findSessionScheduleIssues(
        [{ date: '2026-01-10', buoi: 'sang', startTime: '07:00', endTime: '11:00' }],
        '2026-01-05',
        '2026-01-07',
      ),
    ).toEqual([{ index: 0, code: 'OUTSIDE_RETREAT' }])
  })

  it('rejects overlapping times on the same day (AC4)', () => {
    expect(
      findSessionScheduleIssues(
        [
          { date: '2026-01-05', buoi: 'sang', startTime: '07:00', endTime: '12:00' },
          { date: '2026-01-05', buoi: 'chieu', startTime: '11:30', endTime: '17:00' },
        ],
        '2026-01-05',
        '2026-01-07',
      ),
    ).toEqual([{ index: 1, code: 'OVERLAP' }])
  })
})

describe('assertSessionSchedule', () => {
  it('throws DomainError on the first issue', () => {
    expect(() =>
      assertSessionSchedule(
        [{ date: '2026-02-01', buoi: 'sang', startTime: '07:00', endTime: '11:00' }],
        '2026-01-05',
        '2026-01-07',
      ),
    ).toThrow(DomainError)
  })
})
