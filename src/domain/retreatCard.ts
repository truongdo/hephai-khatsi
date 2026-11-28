import type { RetreatStatus, RetreatType } from './retreat'
import type { SanghaType } from './types'

/** PDF layouts for attendance cards (R34). */
export type RetreatCardLayout = 'a4_8' | 'badge_9x13'

/** How the admin picks who to print (R34, AC27). */
export type RetreatCardPrintScope = 'all' | 'org' | 'selected'

export type RetreatCardMember = {
  id: string
  phapDanh: string | null
  theDanh: string | null
  sanghaType: SanghaType
  giaoPhamHePhaiRank: string | null
  photoPath: string | null
}

/**
 * One official attendee card row. Staff card routes are the only list that
 * returns `qrToken` (R32); other staff lists strip it.
 */
export type RetreatCardAttendee = {
  registrationId: string
  orgUnitId: string
  orgUnitName: string
  room: string | null
  qrToken: string
  version: number
  member: RetreatCardMember
}

export type RetreatCardListMeta = {
  id: string
  name: string
  type: RetreatType
  status: RetreatStatus
  thoiGianBatDau: string
  thoiGianKetThuc: string
  diaDiem: string
}

/** Payload of the QR on a card / badge: the raw `qr_token` string (phase 8 scans it). */
export function retreatCardQrPayload(qrToken: string): string {
  return qrToken
}
