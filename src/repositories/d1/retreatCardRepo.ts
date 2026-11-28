import { dataApi, type DataApiClient } from '#/data/apiClient'
import type { RetreatCardStore } from '#/repositories/retreatCardRepo'

export function createD1RetreatCardRepo(api: DataApiClient = dataApi): RetreatCardStore {
  return {
    list: (input) => api.post('retreat-cards/list', input),
    reissueQr: (input) => api.post('registrations/reissue-qr', input),
    withdraw: (input) => api.post('registrations/withdraw', input),
    myCard: (input) => api.post('my-retreats/card', input),
  }
}

export const d1RetreatCardRepo: RetreatCardStore = createD1RetreatCardRepo()
