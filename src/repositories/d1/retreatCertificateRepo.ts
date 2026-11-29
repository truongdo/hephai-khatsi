import { dataApi, type DataApiClient } from '#/data/apiClient'
import type { RetreatCertificateStore } from '#/repositories/retreatCertificateRepo'

export function createD1RetreatCertificateRepo(
  api: DataApiClient = dataApi,
): RetreatCertificateStore {
  return {
    list: (input) => api.post('certificates/list', input),
    lookup: (input) => api.post('certificates/lookup', input),
    myCertificate: (input) => api.post('my-retreats/certificate', input),
  }
}

export const d1RetreatCertificateRepo: RetreatCertificateStore = createD1RetreatCertificateRepo()
