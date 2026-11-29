import { dataApi, type DataApiClient } from '#/data/apiClient'
import type { RetreatOrgListStore } from '#/repositories/retreatOrgListRepo'

// RetreatOrgListStore over /api/data/retreat-org-lists/*, retreats/finalize,
// registrations/set-room and retreat-actions/list
// (src/worker/dataApi/handlers/retreatOrgLists.ts).

export function createD1RetreatOrgListRepo(api: DataApiClient = dataApi): RetreatOrgListStore {
  return {
    list: (input) => api.post('retreat-org-lists/list', input),
    send: (input) => api.post('retreat-org-lists/send', input),
    accept: (input) => api.post('retreat-org-lists/accept', input),
    returnList: (input) => api.post('retreat-org-lists/return', input),
    finalize: (input) => api.post('retreats/finalize', input),
    setRoom: (input) => api.post('registrations/set-room', input),
    listActions: (input) => api.post('retreat-actions/list', input),
  }
}

export const d1RetreatOrgListRepo: RetreatOrgListStore = createD1RetreatOrgListRepo()
