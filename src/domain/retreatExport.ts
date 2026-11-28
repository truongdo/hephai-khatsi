import { formatAddressDisplay, type AddressValue } from '#/domain/address'
import { compareRetreatAttendees } from '#/domain/retreatAttendeeSort'
import type { SanghaType } from '#/domain/types'
import type { RetreatExtraField, RetreatType } from '#/domain/retreat'
import type {
  RegistrationParticipation,
  RegistrationStatus,
} from '#/domain/retreatRegistration'
import { sanitizeExcelSheetName } from '#/domain/membersHaLapGroups'
import { rankLabel } from '#/components/filler/fillerFormOptions'
import { m } from '#/paraglide/messages'

/** Which registrations the export / import file covers. */
export type RetreatExportScope = 'approved_or_official' | 'all'

export type RetreatExportKind =
  | 'attendees'
  | 'by_org'
  | 'lodging_cccd'
  | 'by_room'
  | 'with_answers'

export type RetreatExportMember = {
  id: string
  phapDanh: string | null
  theDanh: string | null
  sanghaType: SanghaType
  giaoPhamHePhaiRank: string | null
  thoGioiTyKheoYear: number | null
  haLap: number | null
  sapXepHaLap: string | null
  ngaySinh: string | null
  dienThoai: string | null
  cccd: string | null
  cccdMeta: { ngayCap?: string; noiCap?: string } | null
  diaChiThuongTru: AddressValue | string | null
  templeName: string | null
}

/** One registration + member fields the Excel builders need (R26–R30). */
export type RetreatExportAttendee = {
  registrationId: string
  orgUnitId: string
  orgUnitName: string
  orgUnitSortOrder: number
  status: RegistrationStatus
  participation: RegistrationParticipation | null
  room: string | null
  extraAnswers: Record<string, string | number | boolean>
  member: RetreatExportMember
}

export type RetreatExportMeta = {
  id: string
  name: string
  type: RetreatType
  extraFields: RetreatExtraField[]
}

export type RetreatExportCell = string | number

const OFFICIAL_PARTICIPATION = new Set<RegistrationParticipation>([
  'official',
  'completed',
  'not_passed',
])

/** Mock-up "Chỉ người đã duyệt / chính thức": approved or post-finalize official-ish; not withdrawn. */
export function isApprovedOrOfficial(row: {
  status: RegistrationStatus
  participation: RegistrationParticipation | null
}): boolean {
  if (row.status === 'cancelled' || row.participation === 'withdrawn') return false
  if (row.status === 'approved') return true
  return row.participation != null && OFFICIAL_PARTICIPATION.has(row.participation)
}

export function filterExportAttendees(
  rows: readonly RetreatExportAttendee[],
  scope: RetreatExportScope,
): RetreatExportAttendee[] {
  return scope === 'all' ? [...rows] : rows.filter(isApprovedOrOfficial)
}

function sortInput(row: RetreatExportAttendee, skipOrgUnitOrder: boolean) {
  return {
    skipOrgUnitOrder,
    orgUnitSortOrder: row.orgUnitSortOrder,
    sanghaType: row.member.sanghaType,
    giaoPhamHePhaiRank: row.member.giaoPhamHePhaiRank ?? undefined,
    thoGioiTyKheoYear: row.member.thoGioiTyKheoYear,
    sapXepHaLap: row.member.sapXepHaLap,
    haLap: row.member.haLap,
    phapDanh: row.member.phapDanh,
  }
}

/** R24 order; giao_doan retreats skip the Giáo đoàn key. */
export function sortExportAttendees(
  rows: readonly RetreatExportAttendee[],
  retreatType: RetreatType,
): RetreatExportAttendee[] {
  const skipOrgUnitOrder = retreatType === 'giao_doan'
  return [...rows].sort((a, b) =>
    compareRetreatAttendees(sortInput(a, skipOrgUnitOrder), sortInput(b, skipOrgUnitOrder)),
  )
}

function formatDateDdMmYyyy(value: string | null | undefined): string {
  if (value == null || value === '') return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return value
  const [, year, month, day] = match
  return `${day}-${month}-${year}`
}

function yearOfBirth(ngaySinh: string | null): string {
  if (!ngaySinh) return ''
  const match = /^(\d{4})/.exec(ngaySinh.trim())
  return match?.[1] ?? ''
}

function danhXungPhapDanh(member: RetreatExportMember): string {
  const rank = rankLabel(member.giaoPhamHePhaiRank ?? undefined, member.sanghaType)
  const name = member.phapDanh?.trim() || ''
  return [rank, name].filter(Boolean).join(' ').trim()
}

function statusLabel(status: RegistrationStatus): string {
  switch (status) {
    case 'pending':
      return m.admin_retreat_registrations_status_pending()
    case 'approved':
      return m.admin_retreat_registrations_status_approved()
    case 'rejected':
      return m.admin_retreat_registrations_status_rejected()
    case 'cancelled':
      return m.admin_retreat_registrations_status_cancelled()
  }
}

function formatAnswer(field: RetreatExtraField, value: string | number | boolean | undefined): string {
  if (value === undefined || value === '') return ''
  if (typeof value === 'boolean') {
    return value ? m.retreat_portal_extra_boolean_yes() : m.retreat_portal_extra_boolean_no()
  }
  if (field.kind === 'date' && typeof value === 'string') return formatDateDdMmYyyy(value)
  return String(value)
}

/** Extra field whose label is "Ngày đến" (R28), if the retreat has one. */
function ngayDenField(fields: readonly RetreatExtraField[]): RetreatExtraField | null {
  return fields.find((field) => field.label.trim().toLowerCase() === 'ngày đến') ?? null
}

const ATTENDEE_HEADERS = (): string[] => [
  m.retreat_export_col_stt(),
  m.retreat_export_col_org(),
  m.retreat_export_col_danh_xung_phap_danh(),
  m.retreat_export_col_the_danh(),
  m.retreat_export_col_gioi_pham(),
  m.retreat_export_col_nam_tho_ty_kheo(),
  m.retreat_export_col_ha_lap(),
  m.retreat_export_col_nam_sinh(),
  m.retreat_export_col_temple(),
  m.retreat_export_col_phone(),
  m.retreat_export_col_room(),
  m.retreat_export_col_status(),
]

function attendeeDataRow(row: RetreatExportAttendee, index: number): RetreatExportCell[] {
  const { member } = row
  return [
    index + 1,
    row.orgUnitName,
    danhXungPhapDanh(member),
    member.theDanh ?? '',
    rankLabel(member.giaoPhamHePhaiRank ?? undefined, member.sanghaType) ?? '',
    member.thoGioiTyKheoYear ?? '',
    member.haLap ?? '',
    yearOfBirth(member.ngaySinh),
    member.templeName ?? '',
    member.dienThoai ?? '',
    row.room ?? '',
    statusLabel(row.status),
  ]
}

/** R26: one sheet, R24 order. */
export function buildAttendeesSheet(rows: readonly RetreatExportAttendee[]): RetreatExportCell[][] {
  return [ATTENDEE_HEADERS(), ...rows.map((row, index) => attendeeDataRow(row, index))]
}

function uniqueSheetName(baseName: string, used: Set<string>): string {
  let candidate = sanitizeExcelSheetName(baseName || m.retreat_export_sheet_empty_org())
  if (!used.has(candidate)) {
    used.add(candidate)
    return candidate
  }
  for (let n = 2; n < 100; n++) {
    const suffix = ` (${n})`
    candidate = sanitizeExcelSheetName(`${baseName.slice(0, Math.max(0, 31 - suffix.length))}${suffix}`)
    if (!used.has(candidate)) {
      used.add(candidate)
      return candidate
    }
  }
  candidate = sanitizeExcelSheetName(`${baseName.slice(0, 24)}-${used.size}`)
  used.add(candidate)
  return candidate
}

/** R27: one sheet per Giáo đoàn (hệ phái), each sheet R24 without re-sorting org. */
export function buildByOrgSheets(
  rows: readonly RetreatExportAttendee[],
): Array<{ name: string; rows: RetreatExportCell[][] }> {
  const byOrg = new Map<string, { name: string; sortOrder: number; items: RetreatExportAttendee[] }>()
  for (const row of rows) {
    const group = byOrg.get(row.orgUnitId)
    if (group) group.items.push(row)
    else {
      byOrg.set(row.orgUnitId, {
        name: row.orgUnitName,
        sortOrder: row.orgUnitSortOrder,
        items: [row],
      })
    }
  }
  const ordered = [...byOrg.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'vi'))
  const used = new Set<string>()
  return ordered.map((group) => {
    const sorted = sortExportAttendees(group.items, 'giao_doan')
    return {
      name: uniqueSheetName(group.name, used),
      rows: [ATTENDEE_HEADERS(), ...sorted.map((row, index) => attendeeDataRow(row, index))],
    }
  })
}

/** R28: lodging list with CCCD; optional Ngày đến column when the retreat has that question. */
export function buildLodgingSheet(
  rows: readonly RetreatExportAttendee[],
  extraFields: readonly RetreatExtraField[],
): RetreatExportCell[][] {
  const arrival = ngayDenField(extraFields)
  const headers = [
    m.retreat_export_col_stt(),
    m.retreat_export_col_ho_ten(),
    m.retreat_export_col_phap_danh(),
    m.retreat_export_col_ngay_sinh(),
    m.retreat_export_col_gioi_tinh(),
    m.retreat_export_col_cccd(),
    m.retreat_export_col_cccd_ngay_cap(),
    m.retreat_export_col_cccd_noi_cap(),
    m.retreat_export_col_dia_chi(),
    m.retreat_export_col_room(),
    ...(arrival ? [m.retreat_export_col_ngay_den()] : []),
  ]
  return [
    headers,
    ...rows.map((row, index) => {
      const { member } = row
      const cells: RetreatExportCell[] = [
        index + 1,
        member.theDanh ?? '',
        member.phapDanh ?? '',
        formatDateDdMmYyyy(member.ngaySinh),
        member.sanghaType === 'tang' ? m.retreat_export_gender_tang() : m.retreat_export_gender_ni(),
        member.cccd ?? '',
        formatDateDdMmYyyy(member.cccdMeta?.ngayCap),
        member.cccdMeta?.noiCap ?? '',
        formatAddressDisplay(member.diaChiThuongTru ?? undefined),
        row.room ?? '',
      ]
      if (arrival) cells.push(formatAnswer(arrival, row.extraAnswers[arrival.key]))
      return cells
    }),
  ]
}

/** R29: one sheet, empty room last, R24 within each room. */
export function buildByRoomSheet(
  rows: readonly RetreatExportAttendee[],
  retreatType: RetreatType,
): RetreatExportCell[][] {
  const withRoom: RetreatExportAttendee[] = []
  const without: RetreatExportAttendee[] = []
  for (const row of rows) {
    if (row.room == null || row.room.trim() === '') without.push(row)
    else withRoom.push(row)
  }
  const roomKeys = [...new Set(withRoom.map((row) => row.room!.trim()))].sort((a, b) =>
    a.localeCompare(b, 'vi', { sensitivity: 'base' }),
  )
  const ordered: RetreatExportAttendee[] = []
  for (const room of roomKeys) {
    ordered.push(
      ...sortExportAttendees(
        withRoom.filter((row) => row.room!.trim() === room),
        retreatType,
      ),
    )
  }
  ordered.push(...sortExportAttendees(without, retreatType))
  return [ATTENDEE_HEADERS(), ...ordered.map((row, index) => attendeeDataRow(row, index))]
}

/** R30: R26 columns plus one column per extra field (retreat field order). */
export function buildAnswersSheet(
  rows: readonly RetreatExportAttendee[],
  extraFields: readonly RetreatExtraField[],
): RetreatExportCell[][] {
  const headers = [...ATTENDEE_HEADERS(), ...extraFields.map((field) => field.label)]
  return [
    headers,
    ...rows.map((row, index) => [
      ...attendeeDataRow(row, index),
      ...extraFields.map((field) => formatAnswer(field, row.extraAnswers[field.key])),
    ]),
  ]
}

export type RetreatExportWorkbookSheet = { name: string; rows: RetreatExportCell[][] }

export function buildExportWorkbook(
  kind: RetreatExportKind,
  rows: readonly RetreatExportAttendee[],
  meta: Pick<RetreatExportMeta, 'type' | 'extraFields'>,
): RetreatExportWorkbookSheet[] {
  switch (kind) {
    case 'attendees':
      return [{ name: sanitizeExcelSheetName(m.retreat_export_filename_attendees()), rows: buildAttendeesSheet(rows) }]
    case 'by_org': {
      const sheets = buildByOrgSheets(rows)
      return sheets.length > 0
        ? sheets
        : [{ name: sanitizeExcelSheetName(m.retreat_export_sheet_empty_org()), rows: buildAttendeesSheet([]) }]
    }
    case 'lodging_cccd':
      return [
        {
          name: sanitizeExcelSheetName(m.retreat_export_filename_lodging()),
          rows: buildLodgingSheet(rows, meta.extraFields),
        },
      ]
    case 'by_room':
      return [
        {
          name: sanitizeExcelSheetName(m.retreat_export_filename_by_room()),
          rows: buildByRoomSheet(rows, meta.type),
        },
      ]
    case 'with_answers':
      return [
        {
          name: sanitizeExcelSheetName(m.retreat_export_filename_answers()),
          rows: buildAnswersSheet(rows, meta.extraFields),
        },
      ]
  }
}

function formatLocalDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function kindFilenameSlug(kind: RetreatExportKind): string {
  switch (kind) {
    case 'attendees':
      return m.retreat_export_filename_attendees()
    case 'by_org':
      return m.retreat_export_filename_by_org()
    case 'lodging_cccd':
      return m.retreat_export_filename_lodging()
    case 'by_room':
      return m.retreat_export_filename_by_room()
    case 'with_answers':
      return m.retreat_export_filename_answers()
  }
}

/** File name = retreat name + list type + export date. */
export function buildRetreatExportFilename(
  retreatName: string,
  kind: RetreatExportKind,
  date: Date = new Date(),
): string {
  const safeName = retreatName
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 80)
  return `${safeName || 'khoa-tu'}-${kindFilenameSlug(kind)}-${formatLocalDate(date)}.xlsx`
}
