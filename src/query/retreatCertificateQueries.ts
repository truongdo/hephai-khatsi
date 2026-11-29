import { queryOptions } from '@tanstack/react-query'
import { retreatCertificateRepo } from '#/repositories/retreatCertificateRepo'
import { retreatCertificateKeys } from './retreatCertificateKeys'

/** Public `/cn/$so` — issued snapshots are frozen. */
export function certificateLookupQuery(number: string) {
  return queryOptions({
    queryKey: retreatCertificateKeys.lookup(number),
    queryFn: () => retreatCertificateRepo.lookup({ number }),
    staleTime: 5 * 60_000,
  })
}
