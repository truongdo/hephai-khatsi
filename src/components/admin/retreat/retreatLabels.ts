import { isoToGmt7Date } from '#/domain/gmt7Date'
import {
  RETREAT_LOAI_VALUES,
  type RetreatLoai,
  type RetreatStatus,
  type RetreatType,
} from '#/domain/retreat'
import { m } from '#/paraglide/messages'

export type RetreatDisplayStatus = RetreatStatus | 'ongoing'

export function retreatLoaiLabel(loai: RetreatLoai): string {
  switch (loai) {
    case 'truyen_thong':
      return m.retreat_form_loai_truyen_thong()
    case 'boi_duong_tru_tri':
      return m.retreat_form_loai_boi_duong_tru_tri()
    case 'boi_duong_toan_he_phai':
      return m.retreat_form_loai_boi_duong_toan_he_phai()
    case 'song_chung_tu_hoc':
      return m.retreat_form_loai_song_chung_tu_hoc()
    case 'gioi_dinh':
      return m.retreat_form_loai_gioi_dinh()
    case 'boi_duong_noi_bo':
      return m.retreat_form_loai_boi_duong_noi_bo()
    case 'chuyen_de':
      return m.retreat_form_loai_chuyen_de()
    case 'khac':
      return m.retreat_form_loai_khac()
  }
}

export function retreatTypeLabel(type: RetreatType): string {
  return type === 'he_phai'
    ? m.retreat_form_type_he_phai()
    : m.retreat_form_type_giao_doan()
}

export function retreatStatusLabel(status: RetreatDisplayStatus): string {
  switch (status) {
    case 'draft':
      return m.admin_retreats_status_draft()
    case 'open':
      return m.admin_retreats_status_open()
    case 'closed':
      return m.admin_retreats_status_closed()
    case 'finalized':
      return m.admin_retreats_status_finalized()
    case 'ongoing':
      return m.retreat_form_status_ongoing()
    case 'finished':
      return m.admin_retreats_status_finished()
  }
}

export const RETREAT_STATUS_COLOR: Record<RetreatDisplayStatus, string> = {
  draft: 'jade',
  open: 'teal',
  closed: 'clay',
  finalized: 'teal',
  ongoing: 'saffron',
  finished: 'gray',
}

/** Select data for the loại filter / field; labels are read at call time. */
export function retreatLoaiOptions(): { value: RetreatLoai; label: string }[] {
  return RETREAT_LOAI_VALUES.map((loai) => ({
    value: loai,
    label: retreatLoaiLabel(loai),
  }))
}

export function retreatTypeOptions(): { value: RetreatType; label: string }[] {
  return [
    { value: 'he_phai', label: m.retreat_form_type_he_phai() },
    { value: 'giao_doan', label: m.retreat_form_type_giao_doan() },
  ]
}

export function formatGmt7Date(iso: string): string {
  const ymd = isoToGmt7Date(iso)
  if (!ymd) return ''
  const [year, month, day] = ymd.split('-')
  return `${day}/${month}/${year}`
}

/** `05/01/2027 14:30` in GMT+7 (empty for an invalid instant). */
export function formatGmt7DateTime(iso: string): string {
  const date = formatGmt7Date(iso)
  if (!date) return ''
  const shifted = new Date(new Date(iso).getTime() + 7 * 60 * 60 * 1000)
  const hours = String(shifted.getUTCHours()).padStart(2, '0')
  const minutes = String(shifted.getUTCMinutes()).padStart(2, '0')
  return `${date} ${hours}:${minutes}`
}

export function formatDateRange(start: string, end: string): string {
  return `${formatGmt7Date(start)} – ${formatGmt7Date(end)}`
}
