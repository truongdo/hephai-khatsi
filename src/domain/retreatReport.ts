/**
 * R50 / AC40: pure view-model for the finish summary Excel (4 sheets).
 * Numbers must match the Kết thúc tab.
 */
import { sanitizeExcelSheetName } from '#/domain/membersHaLapGroups'
import type { RegistrationParticipation } from './retreatRegistration'

export type RetreatReportMeta = {
  name: string
  type: string
  loai: string
  diaDiem: string
  startDate: string | null
  endDate: string | null
  code: string
}

export type RetreatReportOrgRow = {
  orgUnitId: string
  orgUnitName: string
  orgUnitSortOrder: number
  registeredCount: number
  approvedCount: number
  officialCount: number
  presentCount: number
  passedCount: number
  certificateCount: number
  averageRate: number | null
}

export type RetreatReportSessionRow = {
  sessionId: string
  date: string
  buoi: string
  startTime: string
  endTime: string
  noiDung: string
  presentCount: number
  officialCount: number
  rate: number | null
}

export type RetreatReportMemberRow = {
  registrationId: string
  orgUnitName: string
  phapDanh: string | null
  theDanh: string | null
  participation: RegistrationParticipation | null
  presentBySession: Record<string, boolean>
  presentCount: number
  elapsedSessionCount: number
  rate: number | null
  certificateNumber: string | null
}

export type RetreatReportSummary = {
  registeredCount: number
  approvedCount: number
  officialCount: number
  presentCount: number
  passedCount: number
  certificateCount: number
  averageRate: number | null
  orgs: RetreatReportOrgRow[]
  sessions: RetreatReportSessionRow[]
  members: RetreatReportMemberRow[]
}

export type RetreatReportSheet = {
  name: string
  rows: Array<Array<string | number>>
}

function pct(rate: number | null): string | number {
  if (rate === null) return ''
  return Math.round(rate * 1000) / 10
}

function resultLabel(participation: RegistrationParticipation | null): string {
  if (participation === 'completed') return 'Hoàn thành'
  if (participation === 'not_passed') return 'Chưa đạt'
  if (participation === 'withdrawn') return 'Huỷ tham dự'
  return ''
}

/** Build the four R50 sheets from the same summary the finish tab shows. */
export function buildRetreatReportSheets(
  meta: RetreatReportMeta,
  summary: RetreatReportSummary,
): RetreatReportSheet[] {
  const overview: Array<Array<string | number>> = [
    ['Thông tin khoá tu'],
    ['Tên', meta.name],
    ['Cấp', meta.type],
    ['Loại', meta.loai],
    ['Mã', meta.code],
    ['Địa điểm', meta.diaDiem],
    ['Ngày bắt đầu', meta.startDate ?? ''],
    ['Ngày kết thúc', meta.endDate ?? ''],
    [],
    ['Số liệu'],
    ['Đăng ký', summary.registeredCount],
    ['Được duyệt', summary.approvedCount],
    ['Chính thức', summary.officialCount],
    ['Có mặt (≥ 1 buổi)', summary.presentCount],
    ['Đạt / hoàn thành', summary.passedCount],
    ['Được cấp chứng nhận', summary.certificateCount],
    ['Tỷ lệ trung bình (%)', pct(summary.averageRate)],
  ]

  const byOrg: Array<Array<string | number>> = [
    [
      'Giáo đoàn',
      'Đăng ký',
      'Được duyệt',
      'Chính thức',
      'Có mặt',
      'Hoàn thành',
      'Chứng nhận',
      'Tỷ lệ TB (%)',
    ],
    ...summary.orgs.map((row) => [
      row.orgUnitName,
      row.registeredCount,
      row.approvedCount,
      row.officialCount,
      row.presentCount,
      row.passedCount,
      row.certificateCount,
      pct(row.averageRate),
    ]),
  ]

  const bySession: Array<Array<string | number>> = [
    ['Ngày', 'Buổi', 'Giờ bắt đầu', 'Giờ kết thúc', 'Nội dung', 'Có mặt', 'Chính thức', 'Tỷ lệ (%)'],
    ...summary.sessions.map((row) => [
      row.date,
      row.buoi,
      row.startTime,
      row.endTime,
      row.noiDung,
      row.presentCount,
      row.officialCount,
      pct(row.rate),
    ]),
  ]

  const sessionIds = summary.sessions.map((s) => s.sessionId)
  const memberHeader: Array<string | number> = [
    'Pháp danh',
    'Thế danh',
    'Giáo đoàn',
    ...summary.sessions.map((s) => `${s.date} ${s.buoi}`),
    'Có mặt',
    'Số buổi',
    'Tỷ lệ (%)',
    'Kết quả',
    'Số chứng nhận',
  ]
  const byMember: Array<Array<string | number>> = [
    memberHeader,
    ...summary.members.map((row) => [
      row.phapDanh ?? '',
      row.theDanh ?? '',
      row.orgUnitName,
      ...sessionIds.map((id) => (row.presentBySession[id] ? 1 : 0)),
      row.presentCount,
      row.elapsedSessionCount,
      pct(row.rate),
      resultLabel(row.participation),
      row.certificateNumber ?? '',
    ]),
  ]

  return [
    { name: sanitizeExcelSheetName('Tổng quan'), rows: overview },
    { name: sanitizeExcelSheetName('Theo Giáo đoàn'), rows: byOrg },
    { name: sanitizeExcelSheetName('Theo buổi'), rows: bySession },
    { name: sanitizeExcelSheetName('Theo thành viên'), rows: byMember },
  ]
}

export function buildRetreatReportFilename(retreatName: string, date = new Date()): string {
  const stamp = date.toISOString().slice(0, 10)
  const safe = retreatName.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'khoa-tu'
  return `bao-cao-tong-ket-${safe}-${stamp}.xlsx`
}
