import type { RetreatCertificateRecord } from '#/domain/retreatCertificate'
import type { RetreatCertificateLookupViewModel } from '#/domain/retreatCertificateViewModel'
import { d1RetreatCertificateRepo } from '#/repositories/d1/retreatCertificateRepo'

export type RetreatCertificateListResult = {
  items: RetreatCertificateRecord[]
}

/** Public lookup by number: no SĐT / CCCD / ngày sinh (AC41). */
export type RetreatCertificateLookupResult =
  | RetreatCertificateLookupViewModel
  | { found: false }

export type RetreatCertificateStore = {
  list: (input: { retreatId: string }) => Promise<RetreatCertificateListResult>
  lookup: (input: { number: string }) => Promise<RetreatCertificateLookupResult>
  myCertificate: (input: {
    sessionToken: string
    registrationId: string
  }) => Promise<RetreatCertificateRecord>
}

export const retreatCertificateRepo: RetreatCertificateStore = d1RetreatCertificateRepo
