import { dataApi, type DataApiClient } from '#/data/apiClient'
import type { RetreatExportStore } from '#/repositories/retreatExportRepo'

export function createD1RetreatExportRepo(api: DataApiClient = dataApi): RetreatExportStore {
  return {
    rows: (input) => api.post('retreat-exports/rows', input),
    importRooms: (input) => api.post('registrations/import-rooms', input),
  }
}

export const d1RetreatExportRepo: RetreatExportStore = createD1RetreatExportRepo()
