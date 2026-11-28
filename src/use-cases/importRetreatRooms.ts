import { DATA_API_MAX_IDS } from '#/domain/dataApiLimits'
import { parseRoomImportWorkbook } from '#/domain/retreatExportExcel'
import {
  retreatExportRepo,
  type ImportRoomsResult,
  type RetreatExportStore,
} from '#/repositories/retreatExportRepo'

export type ImportRetreatRoomsInput = {
  retreatId: string
  file: ArrayBuffer
}

/** Parse the Excel file and import rooms in chunks of DATA_API_MAX_IDS (R31, AC26). */
export async function importRetreatRooms(
  input: ImportRetreatRoomsInput,
  store: Pick<RetreatExportStore, 'importRooms'> = retreatExportRepo,
): Promise<ImportRoomsResult> {
  const parsed = parseRoomImportWorkbook(input.file)
  const updated: ImportRoomsResult['updated'] = []
  const errors: ImportRoomsResult['errors'] = []

  for (let i = 0; i < parsed.length; i += DATA_API_MAX_IDS) {
    const chunk = parsed.slice(i, i + DATA_API_MAX_IDS)
    const result = await store.importRooms({
      retreatId: input.retreatId,
      rows: chunk.map((row) => ({ row: row.row, id: row.registrationId, room: row.room })),
    })
    updated.push(...result.updated)
    errors.push(...result.errors)
  }

  return { updated, errors }
}
