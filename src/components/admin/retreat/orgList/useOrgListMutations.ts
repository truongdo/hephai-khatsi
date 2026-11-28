import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import type { AuthClaims } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import { adminKeys } from '#/query/adminKeys'
import { retreatOrgListKeys } from '#/query/retreatOrgListKeys'
import { retreatRegistrationKeys } from '#/query/retreatRegistrationKeys'
import { withRoomInRegistrationList, withRoomInSummary } from '#/query/registrationRoomCache'
import type { ListOrgListsResult } from '#/repositories/retreatOrgListRepo'
import type { RegistrationListResult } from '#/repositories/retreatRegistrationRepo'
import { acceptRetreatOrgList } from '#/use-cases/acceptRetreatOrgList'
import { finalizeRetreat } from '#/use-cases/finalizeRetreat'
import { returnRetreatOrgList } from '#/use-cases/returnRetreatOrgList'
import { sendRetreatOrgList } from '#/use-cases/sendRetreatOrgList'
import { setRegistrationRoom } from '#/use-cases/setRegistrationRoom'

/**
 * Org list actions, finalize and room. A list action or finalize refreshes the
 * org lists, the history and the registrations (their rows lock / unlock) and
 * stays pending until they are back; a room patches the loaded pages instead.
 */
export function useOrgListMutations(retreat: Pick<Retreat, 'id' | 'type' | 'orgUnitId'>, claims: AuthClaims) {
  const queryClient = useQueryClient()
  const retreatId = retreat.id
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: retreatOrgListKeys.byRetreat(retreatId) }),
      queryClient.invalidateQueries({ queryKey: retreatRegistrationKeys.all(retreatId) }),
    ])

  const send = useMutation({
    mutationFn: (orgUnitId: string) => sendRetreatOrgList({ claims, retreatId, orgUnitId }),
    onSuccess: refresh,
  })

  const accept = useMutation({
    mutationFn: (orgUnitId: string) => acceptRetreatOrgList({ claims, retreatId, orgUnitId }),
    onSuccess: refresh,
  })

  const returnList = useMutation({
    mutationFn: (variables: { orgUnitId: string; note: string }) =>
      returnRetreatOrgList({ claims, retreatId, ...variables }),
    onSuccess: refresh,
  })

  const finalize = useMutation({
    mutationFn: () => finalizeRetreat({ claims, retreat }),
    onSuccess: ({ retreat: saved }) => {
      queryClient.setQueryData(adminKeys.retreat(saved.id), saved)
      return Promise.all([
        refresh(),
        queryClient.invalidateQueries({ queryKey: [...adminKeys.all, 'retreats'] }),
      ])
    },
  })

  const room = useMutation({
    mutationFn: (variables: { id: string; room: string }) => setRegistrationRoom({ claims, ...variables }),
    onSuccess: (saved) => {
      queryClient.setQueryData<InfiniteData<ListOrgListsResult, string | undefined>>(
        retreatOrgListKeys.accepted(retreatId),
        (data) => withRoomInSummary(data, saved),
      )
      queryClient.setQueriesData<InfiniteData<RegistrationListResult, string | undefined>>(
        { queryKey: retreatRegistrationKeys.lists(retreatId) },
        (data) => withRoomInRegistrationList(data, saved),
      )
    },
  })

  return { send, accept, returnList, finalize, room }
}
