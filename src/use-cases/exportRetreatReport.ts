import type { FinishSummary } from '#/domain/retreatFinish'
import { downloadRetreatReport } from '#/domain/retreatReportExcel'
import type { RetreatReportMeta, RetreatReportSummary } from '#/domain/retreatReport'
import { retreatFinishRepo, type RetreatFinishStore } from '#/repositories/retreatFinishRepo'

function toReport(summary: FinishSummary): { meta: RetreatReportMeta; summary: RetreatReportSummary } {
  return {
    meta: {
      name: summary.retreat.name,
      type: summary.retreat.type,
      loai: summary.retreat.loai,
      diaDiem: summary.retreat.diaDiem,
      startDate: summary.retreat.startDate,
      endDate: summary.retreat.endDate,
      code: summary.retreat.code,
    },
    summary: {
      registeredCount: summary.registeredCount,
      approvedCount: summary.approvedCount,
      officialCount: summary.officialCount,
      presentCount: summary.presentCount,
      passedCount: summary.passedCount,
      certificateCount: summary.certificateCount,
      averageRate: summary.averageRate,
      orgs: summary.orgs,
      sessions: summary.sessions,
      members: summary.members,
    },
  }
}

/**
 * R50 / AC40: download the finish workbook.
 * Prefer the tab's already-loaded summary so export is one action with no extra request.
 */
export async function exportRetreatReport(
  input: { retreatId: string; summary?: FinishSummary },
  store: Pick<RetreatFinishStore, 'reportRows'> = retreatFinishRepo,
): Promise<void> {
  const payload = input.summary
    ? toReport(input.summary)
    : await store.reportRows({ retreatId: input.retreatId })
  downloadRetreatReport(payload)
}
