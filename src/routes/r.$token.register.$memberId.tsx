import { Navigate, createFileRoute } from '@tanstack/react-router'
import { Center, Loader } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { RetreatRegistrationConfirm } from '#/components/registration/RetreatRegistrationConfirm'
import { useRegistrationRouteContext } from '#/components/registration/registrationRouteContext'
import { fillerMemberQuery } from '#/query/fillerQueries'
import { getMemberSession } from '#/use-cases/memberSessionStorage'

export const Route = createFileRoute('/r/$token/register/$memberId')({
  component: RegistrationConfirmRoute,
})

function RegistrationConfirmRoute() {
  const { token, retreat } = useRegistrationRouteContext()
  const { memberId } = Route.useParams()
  const navigate = Route.useNavigate()
  const session = getMemberSession()
  const hasSession = session?.memberId === memberId
  const memberQuery = useQuery({ ...fillerMemberQuery(memberId), enabled: hasSession })

  // Registering needs a verified member session; start over at the phone step.
  if (!hasSession) {
    return <Navigate to="/r/$token" params={{ token }} replace />
  }

  if (memberQuery.isPending) {
    return (
      <Center p="xl">
        <Loader aria-label="loading" />
      </Center>
    )
  }

  if (memberQuery.isError || !memberQuery.data) {
    return null
  }

  return (
    <RetreatRegistrationConfirm
      retreat={retreat}
      member={memberQuery.data}
      onSessionExpired={() => void navigate({ to: '/r/$token', params: { token }, replace: true })}
    />
  )
}
