import { describe, expect, it } from 'vitest'
import {
  isSessionElapsed,
  isoToGmt7Hm,
  isoToGmt7Minutes,
  pickCurrentSession,
  sessionsOnDate,
} from './retreatSessionPick'

/** 08:00 GMT+7 on 2026-01-08 = 01:00 UTC. */
const AT_0800 = '2026-01-08T01:00:00.000Z'
/** 06:40 GMT+7 — inside sang early window (07:00 − 30). */
const AT_0640 = '2026-01-07T23:40:00.000Z'
/** 11:01 GMT+7 — just after sang end. */
const AT_1101 = '2026-01-08T04:01:00.000Z'
/** 15:00 GMT+7. */
const AT_1500 = '2026-01-08T08:00:00.000Z'

const sang = {
  id: 'sang',
  date: '2026-01-08',
  startTime: '07:00',
  endTime: '11:00',
}
const chieu = {
  id: 'chieu',
  date: '2026-01-08',
  startTime: '14:00',
  endTime: '17:00',
}
const otherDay = {
  id: 'other',
  date: '2026-01-07',
  startTime: '07:00',
  endTime: '11:00',
}

describe('isoToGmt7Minutes / isoToGmt7Hm', () => {
  it('reads GMT+7 wall clock from a UTC instant', () => {
    expect(isoToGmt7Minutes(AT_0800)).toBe(8 * 60)
    expect(isoToGmt7Hm(AT_0800)).toBe('08:00')
  })

  it('returns null / empty for invalid input', () => {
    expect(isoToGmt7Minutes('')).toBeNull()
    expect(isoToGmt7Minutes('nope')).toBeNull()
    expect(isoToGmt7Hm('')).toBe('')
  })
})

describe('sessionsOnDate', () => {
  it('filters and sorts by start time', () => {
    expect(sessionsOnDate([chieu, otherDay, sang], '2026-01-08').map((s) => s.id)).toEqual([
      'sang',
      'chieu',
    ])
  })
})

describe('pickCurrentSession (R38, AC31)', () => {
  it('picks the session whose window covers now', () => {
    expect(pickCurrentSession([sang, chieu, otherDay], AT_0800)?.id).toBe('sang')
    expect(pickCurrentSession([sang, chieu], AT_1500)?.id).toBe('chieu')
  })

  it('allows scanning 30 minutes before start', () => {
    expect(pickCurrentSession([sang, chieu], AT_0640)?.id).toBe('sang')
  })

  it('returns null outside every window', () => {
    expect(pickCurrentSession([sang, chieu], AT_1101)).toBeNull()
  })

  it('ignores sessions on other days', () => {
    expect(pickCurrentSession([otherDay], AT_0800)).toBeNull()
  })
})

describe('isSessionElapsed', () => {
  it('is true for past days and after start today', () => {
    expect(isSessionElapsed(otherDay, AT_0800)).toBe(true)
    expect(isSessionElapsed(sang, AT_0800)).toBe(true)
    expect(isSessionElapsed(chieu, AT_0800)).toBe(false)
  })
})
