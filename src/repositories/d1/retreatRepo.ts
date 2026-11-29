import { dataApi, type DataApiClient } from '#/data/apiClient'
import type { RetreatStore } from '#/repositories/retreatRepo'

// RetreatStore over /api/data/retreats/* and retreat-sessions / retreat-staff
// (src/worker/dataApi/handlers/retreats.ts). The Worker sets `createdBy` from
// the caller's token.

export function createD1RetreatRepo(api: DataApiClient = dataApi): RetreatStore {
  return {
    create: ({ type, orgUnitId, fields }) =>
      api.post('retreats/create', { type, orgUnitId: orgUnitId ?? null, fields }),
    update: (id, fields) => api.post('retreats/update', { id, fields }),
    setStatus: (id, status) => api.post('retreats/set-status', { id, status }),
    getById: (id) => api.post('retreats/get', { id }),
    list: (input) => api.post('retreats/list', input),
    async delete(id) {
      await api.post('retreats/delete', { id })
    },
    async deleteMany(ids) {
      await api.post('retreats/delete-many', { ids })
    },
    listSessions: (retreatId) => api.post('retreat-sessions/list', { retreatId }),
    saveSessions: ({ retreatId, sessions }) =>
      api.post('retreat-sessions/save', { retreatId, sessions }),
    listStaff: (retreatId) => api.post('retreat-staff/list', { retreatId }),
    addStaff: (retreatId, email) => api.post('retreat-staff/add', { retreatId, email }),
    removeStaff: (retreatId, email) => api.post('retreat-staff/remove', { retreatId, email }),
  }
}

export const d1RetreatRepo: RetreatStore = createD1RetreatRepo()
