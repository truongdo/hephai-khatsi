import { Navigate, createFileRoute, redirect } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MyRetreatsPage } from '#/components/registration/MyRetreatsPage'
import { isDomainError } from '#/domain/errors'
import { m } from '#/paraglide/messages'
import { publicRetreatKeys } from '#/query/publicRetreatKeys'
import { myRetreatsQuery } from '#/query/publicRetreatQueries'
import { registrationKeys } from '#/query/registrationKeys'
import { cancelMyRetreat } from '#/use-cases/cancelMyRetreat'
import { clearMemberSession, getMemberSession } from '#/use-cases/memberSessionStorage'

export const Route = createFileRoute('/k/cua-toi')({
  beforeLoad: () => {
    if (!getMemberSession()) {
      throw redirect({ to: '/k/verify', search: { next: 'cua-toi' } })
    }
  },
  component: KCuaToiRoute,
})

function isUnauthorized(error: unknown): boolean {
  return isDomainError(error) && error.code === 'UNAUTHORIZED'
}

function KCuaToiRoute() {
  const queryClient = useQueryClient()
  const session = getMemberSession()
  const sessionToken = session?.sessionToken ?? ''
  const mineQuery = useQuery({ ...myRetreatsQuery(sessionToken), enabled: Boolean(session) })

  const cancelMutation = useMutation({
    mutationFn: (registrationId: string) => cancelMyRetreat({ sessionToken, registrationId }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: publicRetreatKeys.mine(sessionToken) }),
        queryClient.invalidateQueries({ queryKey: registrationKeys.all }),
      ])
    },
  })

  const expired = isUnauthorized(mineQuery.error) || isUnauthorized(cancelMutation.error)
  if (!session || expired) {
    if (expired) clearMemberSession()
    return <Navigate to="/k/verify" search={{ next: 'cua-toi' }} replace />
  }

  const failed = mineQuery.isError || cancelMutation.isError
  return (
    <MyRetreatsPage
      items={mineQuery.data ?? []}
      sessionToken={sessionToken}
      loading={mineQuery.isPending}
      error={failed ? m.retreat_portal_error_generic() : null}
      cancellingId={cancelMutation.isPending ? cancelMutation.variables : null}
      onCancel={(registrationId) => cancelMutation.mutate(registrationId)}
    />
  )
}
