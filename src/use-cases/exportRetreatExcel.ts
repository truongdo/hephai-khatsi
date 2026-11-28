import { downloadRetreatExport } from '#/domain/retreatExportExcel'
import type { RetreatExportKind, RetreatExportScope } from '#/domain/retreatExport'
import { retreatExportRepo, type RetreatExportStore } from '#/repositories/retreatExportRepo'

export type ExportRetreatExcelInput = {
  retreatId: string
  kind: RetreatExportKind
  scope: RetreatExportScope
}

export async function exportRetreatExcel(
  input: ExportRetreatExcelInput,
  store: Pick<RetreatExportStore, 'rows'> = retreatExportRepo,
): Promise<void> {
  const { retreat, rows } = await store.rows({
    retreatId: input.retreatId,
    scope: input.scope,
  })
  downloadRetreatExport({
    kind: input.kind,
    scope: input.scope,
    meta: retreat,
    rows,
  })
}
