import { downloadRetreatReport } from '#/domain/retreatReportExcel'
import { retreatFinishRepo, type RetreatFinishStore } from '#/repositories/retreatFinishRepo'

/** R50: downloads the finish summary workbook from the Worker's report rows. */
export async function exportRetreatReport(
  input: { retreatId: string },
  store: Pick<RetreatFinishStore, 'reportRows'> = retreatFinishRepo,
): Promise<void> {
  const { meta, summary } = await store.reportRows({ retreatId: input.retreatId })
  downloadRetreatReport({ meta, summary })
}
