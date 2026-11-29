import { dataApi, type DataApiClient } from '#/data/apiClient'
import type { RetreatFinishStore } from '#/repositories/retreatFinishRepo'

export function createD1RetreatFinishRepo(api: DataApiClient = dataApi): RetreatFinishStore {
  return {
    preview: (input) => api.post('retreats/finish-preview', input),
    finish: (input) => api.post('retreats/finish', input),
    summary: (input) => api.post('retreats/finish-summary', input),
    reportRows: (input) => api.post('retreat-report/rows', input),
    historyByMember: (input) => api.post('retreat-history/list-by-member', input),
  }
}

export const d1RetreatFinishRepo: RetreatFinishStore = createD1RetreatFinishRepo()
