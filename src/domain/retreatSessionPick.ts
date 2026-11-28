/**
 * R38 / AC31: pick the attendance session that is "current" from wall-clock time.
 * Window: [startTime − 30 minutes, endTime] on today's GMT+7 calendar date.
 */
import { isoToGmt7Date } from './gmt7Date'
import type { RetreatSession } from './retreatSession'

const HM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
const EARLY_MINUTES = 30

export type SessionPickInput = Pick<
  RetreatSession,
  'id' | 'date' | 'startTime' | 'endTime'
>

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** GMT+7 wall-clock minutes since midnight for an ISO instant; null if invalid. */
export function isoToGmt7Minutes(iso: string): number | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000)
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes()
}

/** GMT+7 `HH:MM` for an ISO instant; empty string if invalid. */
export function isoToGmt7Hm(iso: string): string {
  const minutes = isoToGmt7Minutes(iso)
  if (minutes == null) return ''
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`
}

function minutesOfHm(hm: string): number | null {
  const m = HM_RE.exec(hm)
  if (!m) return null
  return Number(m[1]) * 60 + Number(m[2])
}

/** Sessions whose `date` is today's GMT+7 calendar date, ordered by start time. */
export function sessionsOnDate(
  sessions: readonly SessionPickInput[],
  todayGmt7: string,
): SessionPickInput[] {
  return sessions
    .filter((session) => session.date === todayGmt7)
    .slice()
    .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.id.localeCompare(b.id))
}

/**
 * The session whose window covers `nowIso`, or null when none is active (AC31).
 * When several windows overlap, the one with the latest startTime wins.
 */
export function pickCurrentSession(
  sessions: readonly SessionPickInput[],
  nowIso: string,
): SessionPickInput | null {
  const today = isoToGmt7Date(nowIso)
  if (!today) return null
  const nowMinutes = isoToGmt7Minutes(nowIso)
  if (nowMinutes == null) return null

  let best: SessionPickInput | null = null
  let bestStart = -1
  for (const session of sessionsOnDate(sessions, today)) {
    const start = minutesOfHm(session.startTime)
    const end = minutesOfHm(session.endTime)
    if (start == null || end == null) continue
    const windowStart = start - EARLY_MINUTES
    if (nowMinutes >= windowStart && nowMinutes <= end) {
      if (start >= bestStart) {
        best = session
        bestStart = start
      }
    }
  }
  return best
}

/**
 * A session has "diễn ra" (elapsed) when its start is at or before `nowIso`
 * (R40 / R42: past and current sessions count; future ones do not).
 */
export function isSessionElapsed(session: SessionPickInput, nowIso: string): boolean {
  const today = isoToGmt7Date(nowIso)
  if (!today) return false
  if (session.date < today) return true
  if (session.date > today) return false
  const nowMinutes = isoToGmt7Minutes(nowIso)
  const start = minutesOfHm(session.startTime)
  if (nowMinutes == null || start == null) return false
  return nowMinutes >= start
}
