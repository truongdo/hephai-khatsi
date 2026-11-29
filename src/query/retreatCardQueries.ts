import { queryOptions } from '@tanstack/react-query'
import { retreatCardRepo } from '#/repositories/retreatCardRepo'
import { retreatCardKeys } from './retreatCardKeys'

export function retreatCardsQuery(retreatId: string, orgUnitId?: string | null) {
  return queryOptions({
    queryKey: retreatCardKeys.list(retreatId, orgUnitId),
    queryFn: () =>
      retreatCardRepo.list({
        retreatId,
        ...(orgUnitId ? { orgUnitId } : {}),
      }),
    staleTime: 30_000,
  })
}

export function myRetreatCardQuery(sessionToken: string, registrationId: string) {
  return queryOptions({
    queryKey: retreatCardKeys.myCard(sessionToken, registrationId),
    queryFn: () => retreatCardRepo.myCard({ sessionToken, registrationId }),
    staleTime: 60_000,
  })
}
