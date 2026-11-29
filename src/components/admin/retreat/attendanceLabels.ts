import { rankLabel } from '#/components/filler/fillerFormOptions'
import type { SanghaType } from '#/domain/types'
import type { RetreatSessionBuoi } from '#/domain/retreatSession'
import { m } from '#/paraglide/messages'

export function attendanceBuoiLabel(buoi: RetreatSessionBuoi): string {
  switch (buoi) {
    case 'sang':
      return m.retreat_attendance_buoi_sang()
    case 'chieu':
      return m.retreat_attendance_buoi_chieu()
    case 'toi':
      return m.retreat_attendance_buoi_toi()
    case 'khac':
      return m.retreat_attendance_buoi_khac()
  }
}

type AttendanceMemberName = {
  phapDanh: string | null
  theDanh: string | null
  sanghaType: string
  giaoPhamHePhaiRank: string | null
}

/** "Tỳ-kheo Tịnh Tuệ" style line; falls back to the thế danh. */
export function attendanceMemberLabel(member: AttendanceMemberName): string {
  const rank = rankLabel(
    member.giaoPhamHePhaiRank ?? undefined,
    member.sanghaType as SanghaType,
  )
  const line = [rank, member.phapDanh?.trim()].filter(Boolean).join(' ').trim()
  return line || member.theDanh?.trim() || ''
}

/** `0.85` → `85%`; null (no elapsed session / no attendee) → empty. */
export function formatAttendanceRate(rate: number | null): string {
  return rate == null ? '' : `${Math.round(rate * 100)}%`
}

/** `07:00 – 09:00` */
export function formatSessionTimes(session: { startTime: string; endTime: string }): string {
  return `${session.startTime} – ${session.endTime}`
}

/** `05/01/2027` from a stored `YYYY-MM-DD`. */
export function formatSessionDate(date: string): string {
  const [year, month, day] = date.split('-')
  return `${day}/${month}/${year}`
}
