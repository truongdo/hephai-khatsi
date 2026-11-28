import * as XLSX from 'xlsx'
import {
  buildRetreatReportFilename,
  buildRetreatReportSheets,
  type RetreatReportMeta,
  type RetreatReportSummary,
} from './retreatReport'

/** Build and download the finish-summary Excel workbook (R50). */
export function downloadRetreatReport(input: {
  meta: RetreatReportMeta
  summary: RetreatReportSummary
  filename?: string
  date?: Date
}): void {
  const sheets = buildRetreatReportSheets(input.meta, input.summary)
  const workbook = XLSX.utils.book_new()
  for (const sheet of sheets) {
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(sheet.rows), sheet.name)
  }
  XLSX.writeFile(
    workbook,
    input.filename ?? buildRetreatReportFilename(input.meta.name, input.date),
  )
}
