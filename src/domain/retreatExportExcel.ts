import * as XLSX from 'xlsx'
import {
  buildExportWorkbook,
  buildRetreatExportFilename,
  filterExportAttendees,
  sortExportAttendees,
  type RetreatExportAttendee,
  type RetreatExportKind,
  type RetreatExportMeta,
  type RetreatExportScope,
} from '#/domain/retreatExport'
import { m } from '#/paraglide/messages'

export type DownloadRetreatExportInput = {
  kind: RetreatExportKind
  scope: RetreatExportScope
  meta: RetreatExportMeta
  rows: readonly RetreatExportAttendee[]
  filename?: string
  date?: Date
}

/** Build and download the Excel workbook for the chosen kind (R26–R30). */
export function downloadRetreatExport(input: DownloadRetreatExportInput): void {
  const sorted = sortExportAttendees(filterExportAttendees(input.rows, input.scope), input.meta.type)
  const sheets = buildExportWorkbook(input.kind, sorted, input.meta)
  const workbook = XLSX.utils.book_new()
  for (const sheet of sheets) {
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(sheet.rows), sheet.name)
  }
  XLSX.writeFile(
    workbook,
    input.filename ?? buildRetreatExportFilename(input.meta.name, input.kind, input.date),
  )
}

export type ParsedRoomImportRow = {
  /** 1-based spreadsheet row (header is 1). */
  row: number
  registrationId: string
  room: string | null
}

const ID_HEADERS = new Set(['mã đăng ký', 'ma dang ky', 'registration id', 'id'])
const ROOM_HEADERS = new Set(['phòng', 'phong', 'room'])

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFC')
}

/**
 * R31: read an Excel file with columns «Mã đăng ký» and «Phòng».
 * Blank room clears the room. Rows without an id are skipped.
 */
export function parseRoomImportWorkbook(data: ArrayBuffer): ParsedRoomImportRow[] {
  const workbook = XLSX.read(data, { type: 'array' })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) throw new Error(m.retreat_export_import_error_file())
  const sheet = workbook.Sheets[sheetName]
  const aoa = XLSX.utils.sheet_to_json<(string | number | boolean | null | undefined)[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  })
  if (aoa.length < 2) throw new Error(m.retreat_export_import_error_file())

  const header = aoa[0] ?? []
  let idCol = -1
  let roomCol = -1
  for (let i = 0; i < header.length; i++) {
    const name = normalizeHeader(header[i])
    if (idCol < 0 && ID_HEADERS.has(name)) idCol = i
    if (roomCol < 0 && ROOM_HEADERS.has(name)) roomCol = i
  }
  if (idCol < 0 || roomCol < 0) throw new Error(m.retreat_export_import_error_file())

  const rows: ParsedRoomImportRow[] = []
  for (let i = 1; i < aoa.length; i++) {
    const line = aoa[i] ?? []
    const registrationId = String(line[idCol] ?? '').trim()
    if (!registrationId) continue
    const roomRaw = String(line[roomCol] ?? '').trim()
    rows.push({
      row: i + 1,
      registrationId,
      room: roomRaw || null,
    })
  }
  return rows
}
