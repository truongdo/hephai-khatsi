import { Navigate, createFileRoute, redirect } from '@tanstack/react-router'
import { Alert, Center, Loader } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { RetreatRegistrationConfirm } from '#/components/registration/RetreatRegistrationConfirm'
import { m } from '#/paraglide/messages'
import { fillerMemberQuery } from '#/query/fillerQueries'
import { publicRetreatDetailQuery } from '#/query/publicRetreatQueries'
import { getMemberSession } from '#/use-cases/memberSessionStorage'

export const Route = createFileRoute('/k/register/$retreatId')({
  beforeLoad: ({ params }) => {
    if (!getMemberSession()) {
      throw redirect({ to: '/k/verify', search: { retreatId: params.retreatId } })
    }
  },
  component: KRegisterRoute,
})

function KRegisterRoute() {
  const { retreatId } = Route.useParams()
  const navigate = Route.useNavigate()
  const session = getMemberSession()
  const retreatQuery = useQuery(publicRetreatDetailQuery(retreatId))
  const memberQuery = useQuery({
    ...fillerMemberQuery(session?.memberId ?? ''),
    enabled: Boolean(session),
  })

  if (!session) {
    return <Navigate to="/k/verify" search={{ retreatId }} replace />
  }

  if (retreatQuery.isPending || memberQuery.isPending) {
    return (
      <Center p="xl">
        <Loader aria-label="loading" />
      </Center>
    )
  }

  if (retreatQuery.isError || memberQuery.isError) {
    return (
      <Alert color="red" role="alert">
        {m.retreat_portal_error_generic()}
      </Alert>
    )
  }

  return (
    <RetreatRegistrationConfirm
      retreat={retreatQuery.data}
      member={memberQuery.data}
      onRegistered={() => void navigate({ to: '/k/cua-toi' })}
      onSessionExpired={() =>
        void navigate({ to: '/k/verify', search: { retreatId }, replace: true })
      }
    />
  )
}
