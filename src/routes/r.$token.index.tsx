import { createFileRoute } from '@tanstack/react-router'
import { Center, Loader } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { RetreatRegistrationEntry } from '#/components/registration/RetreatRegistrationEntry'
import { useRegistrationRouteContext } from '#/components/registration/registrationRouteContext'
import { getRetreatSelfRegistrationGate } from '#/domain/retreatRegistrationGate'
import { fillerOrgUnitsQuery } from '#/query/fillerQueries'
import { startMemberSession } from '#/use-cases/startMemberSession'
import { verifyMemberSession } from '#/use-cases/verifyMemberSession'

export const Route = createFileRoute('/r/$token/')({
  component: RegistrationEntryRoute,
})

function RegistrationEntryRoute() {
  const { token, invite, retreat } = useRegistrationRouteContext()
  const navigate = Route.useNavigate()
  const orgUnitsQuery = useQuery({ ...fillerOrgUnitsQuery(), enabled: Boolean(invite.orgUnitId) })
  const [newMemberBlocked, setNewMemberBlocked] = useState(false)

  const gateCode = getRetreatSelfRegistrationGate(retreat)

  if (invite.orgUnitId && orgUnitsQuery.isPending) {
    return (
      <Center p="xl">
        <Loader aria-label="loading" />
      </Center>
    )
  }

  const orgUnitName = invite.orgUnitId
    ? (orgUnitsQuery.data?.find((unit) => unit.id === invite.orgUnitId)?.name ?? invite.orgUnitId)
    : undefined

  return (
    <RetreatRegistrationEntry
      retreatName={retreat.name}
      orgUnitName={orgUnitName}
      gateCode={gateCode}
      newMemberBlocked={newMemberBlocked}
      onStart={startMemberSession}
      onVerify={async (input) => {
        const session = await verifyMemberSession(input)
        await navigate({
          to: '/r/$token/register/$memberId',
          params: { token, memberId: session.memberId },
        })
      }}
      onNotFound={(phone) => {
        if (gateCode) {
          setNewMemberBlocked(true)
          return
        }
        void navigate({ to: '/r/$token/member/new', params: { token }, search: { phone } })
      }}
    />
  )
}
