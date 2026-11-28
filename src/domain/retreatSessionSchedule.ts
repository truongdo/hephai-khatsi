import { DomainError } from './errors'
import { isoToGmt7Date } from './gmt7Date'
import type { RetreatSession, RetreatSessionBuoi } from './retreatSession'

const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const HM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/

/** Default windows for "Tạo nhanh Sáng / Chiều / Tối" (mock-up). */
export const QUICK_SESSION_WINDOWS: ReadonlyArray<{
  buoi: Exclude<RetreatSessionBuoi, 'khac'>
  startTime: string
  endTime: string
}> = [
  { buoi: 'sang', startTime: '07:00', endTime: '11:00' },
  { buoi: 'chieu', startTime: '14:00', endTime: '17:00' },
  { buoi: 'toi', startTime: '19:00', endTime: '21:00' },
]

export type SessionScheduleInput = Pick<
  RetreatSession,
  'date' | 'buoi' | 'startTime' | 'endTime'
>

export type SessionScheduleErrorCode =
  | 'INVALID_DATE'
  | 'INVALID_TIME'
  | 'TIME_ORDER'
  | 'OUTSIDE_RETREAT'
  | 'OVERLAP'

export type SessionScheduleIssue = {
  index: number
  code: SessionScheduleErrorCode
}

function parseYmd(date: string): number | null {
  const m = YMD_RE.exec(date)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const t = Date.UTC(y, mo - 1, d)
  if (Number.isNaN(t)) return null
  return t
}

function minutesOf(hm: string): number | null {
  const m = HM_RE.exec(hm)
  if (!m) return null
  return Number(m[1]) * 60 + Number(m[2])
}

/** Inclusive YYYY-MM-DD range (GMT+7 calendar dates). */
export function eachGmt7DateInclusive(startYmd: string, endYmd: string): string[] {
  const start = parseYmd(startYmd)
  const end = parseYmd(endYmd)
  if (start == null || end == null || start > end) return []
  const out: string[] = []
  for (let t = start; t <= end; t += 24 * 60 * 60 * 1000) {
    const d = new Date(t)
    const y = d.getUTCFullYear()
    const m = String(d.getUTCMonth() + 1).padStart(2, '0')
    const day = String(d.getUTCDate()).padStart(2, '0')
    out.push(`${y}-${m}-${day}`)
  }
  return out
}

/**
 * Build sang/chieu/toi for every day in the retreat (AC4). Does not assign ids;
 * the Worker / form fills them in.
 */
export function buildQuickSessions(
  retreatStartIsoOrYmd: string,
  retreatEndIsoOrYmd: string,
): Array<Omit<RetreatSession, 'id' | 'retreatId' | 'noiDung'> & { noiDung: string }> {
  const start = isoToGmt7Date(retreatStartIsoOrYmd) || retreatStartIsoOrYmd
  const end = isoToGmt7Date(retreatEndIsoOrYmd) || retreatEndIsoOrYmd
  const days = eachGmt7DateInclusive(start, end)
  return days.flatMap((date) =>
    QUICK_SESSION_WINDOWS.map((w) => ({
      date,
      buoi: w.buoi,
      startTime: w.startTime,
      endTime: w.endTime,
      noiDung: '',
    })),
  )
}

/**
 * R6 / AC4: sessions must have valid times, lie inside the retreat dates, and
 * not overlap on the same day.
 */
export function findSessionScheduleIssues(
  sessions: readonly SessionScheduleInput[],
  retreatStartIsoOrYmd: string,
  retreatEndIsoOrYmd: string,
): SessionScheduleIssue[] {
  const startYmd = isoToGmt7Date(retreatStartIsoOrYmd) || retreatStartIsoOrYmd
  const endYmd = isoToGmt7Date(retreatEndIsoOrYmd) || retreatEndIsoOrYmd
  const issues: SessionScheduleIssue[] = []

  type Slot = { index: number; start: number; end: number }
  const byDate = new Map<string, Slot[]>()

  sessions.forEach((session, index) => {
    if (parseYmd(session.date) == null) {
      issues.push({ index, code: 'INVALID_DATE' })
      return
    }
    if (session.date < startYmd || session.date > endYmd) {
      issues.push({ index, code: 'OUTSIDE_RETREAT' })
      return
    }
    const start = minutesOf(session.startTime)
    const end = minutesOf(session.endTime)
    if (start == null || end == null) {
      issues.push({ index, code: 'INVALID_TIME' })
      return
    }
    if (start >= end) {
      issues.push({ index, code: 'TIME_ORDER' })
      return
    }
    const list = byDate.get(session.date) ?? []
    list.push({ index, start, end })
    byDate.set(session.date, list)
  })

  for (const slots of byDate.values()) {
    const sorted = [...slots].sort((a, b) => a.start - b.start || a.index - b.index)
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]!
      const cur = sorted[i]!
      if (cur.start < prev.end) {
        issues.push({ index: cur.index, code: 'OVERLAP' })
      }
    }
  }

  return issues
}

export function assertSessionSchedule(
  sessions: readonly SessionScheduleInput[],
  retreatStartIsoOrYmd: string,
  retreatEndIsoOrYmd: string,
): void {
  const issues = findSessionScheduleIssues(sessions, retreatStartIsoOrYmd, retreatEndIsoOrYmd)
  if (issues.length === 0) return
  const first = issues[0]!
  throw new DomainError('INVALID_INPUT', `sessions[${first.index}]: ${first.code}`)
}
