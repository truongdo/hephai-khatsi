import { queryOptions } from '@tanstack/react-query'
import { DomainError } from '#/domain/errors'
import { publicRetreatRepo } from '#/repositories/publicRetreatRepo'
import { listMyRetreats } from '#/use-cases/listMyRetreats'
import { publicRetreatKeys } from './publicRetreatKeys'

export function openRetreatsQuery() {
  return queryOptions({
    queryKey: publicRetreatKeys.open(),
    queryFn: () => publicRetreatRepo.listOpen(),
    staleTime: 60_000,
  })
}

export function publicRetreatDetailQuery(id: string) {
  return queryOptions({
    queryKey: publicRetreatKeys.detail(id),
    queryFn: async () => {
      const retreat = await publicRetreatRepo.getById(id)
      if (!retreat) throw new DomainError('NOT_FOUND', 'Retreat not found')
      return retreat
    },
    staleTime: 60_000,
    retry: false,
  })
}

export function myRetreatsQuery(sessionToken: string) {
  return queryOptions({
    queryKey: publicRetreatKeys.mine(sessionToken),
    queryFn: () => listMyRetreats(sessionToken),
    staleTime: 30_000,
  })
}
