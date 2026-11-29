import { rankLabel } from '#/components/filler/fillerFormOptions'
import { isoToGmt7Date } from './gmt7Date'
import type { RetreatCardAttendee, RetreatCardListMeta } from './retreatCard'

/** Fields drawn on one PDF / electronic attendance card (R34). */
export type RetreatCardPdfViewModel = {
  retreatName: string
  dateRange: string
  diaDiem: string
  danhXungPhapDanh: string
  theDanh: string
  orgUnitName: string
  room: string
  qrToken: string
  photoPath: string | null
}

function formatDateRange(start: string, end: string): string {
  const fmt = (value: string) => {
    const trimmed = value.trim()
    // The retreat stores ISO instants; the card shows the GMT+7 calendar day.
    const day = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : isoToGmt7Date(trimmed)
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
    if (!match) return value
    const [, year, month, date] = match
    return `${date}/${month}/${year}`
  }
  if (!start && !end) return ''
  if (start === end || !end) return fmt(start)
  if (!start) return fmt(end)
  return `${fmt(start)} – ${fmt(end)}`
}

function danhXungPhapDanh(member: RetreatCardAttendee['member']): string {
  const rank = rankLabel(member.giaoPhamHePhaiRank ?? undefined, member.sanghaType)
  const name = member.phapDanh?.trim() || ''
  return [rank, name].filter(Boolean).join(' ').trim()
}

export function toRetreatCardPdfViewModel(
  retreat: RetreatCardListMeta,
  attendee: RetreatCardAttendee,
): RetreatCardPdfViewModel {
  return {
    retreatName: retreat.name,
    dateRange: formatDateRange(retreat.thoiGianBatDau, retreat.thoiGianKetThuc),
    diaDiem: retreat.diaDiem,
    danhXungPhapDanh: danhXungPhapDanh(attendee.member),
    theDanh: attendee.member.theDanh?.trim() || '',
    orgUnitName: attendee.orgUnitName,
    room: attendee.room?.trim() || '',
    qrToken: attendee.qrToken,
    photoPath: attendee.member.photoPath,
  }
}
