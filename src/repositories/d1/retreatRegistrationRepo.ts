import { dataApi, type DataApiClient } from '#/data/apiClient'
import { DATA_API_MAX_IDS } from '#/domain/dataApiLimits'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type { RetreatRegistrationStore } from '#/repositories/retreatRegistrationRepo'
import { chunk } from './paging'

// RetreatRegistrationStore over /api/data/registrations/*
// (src/worker/dataApi/handlers/registrations.ts). The Worker builds the
// server-set fields itself (id, org unit, status, registeredBy, reviewer,
// timestamps), so only what the caller chose is sent.

export function createD1RetreatRegistrationRepo(
  api: DataApiClient = dataApi,
): RetreatRegistrationStore {
  return {
    create: (input) =>
      api.post('registrations/create', { ...input, registeredVia: 'proxy' }),
    getById: (id) => api.post('registrations/get', { id }),
    list: (input) => api.post('registrations/list', input),
    async review(input) {
      const updated: RetreatRegistration[] = []
      for (const idChunk of chunk(input.ids, DATA_API_MAX_IDS)) {
        updated.push(
          ...(await api.post<RetreatRegistration[]>('registrations/review', {
            ...input,
            ids: idChunk,
          })),
        )
      }
      return updated
    },
    cancel: (id) => api.post('registrations/cancel', { id }),
    searchMembers: (input) => api.post('registrations/search-members', input),
  }
}

export const d1RetreatRegistrationRepo: RetreatRegistrationStore =
  createD1RetreatRegistrationRepo()
