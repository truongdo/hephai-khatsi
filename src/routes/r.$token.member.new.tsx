import { createFileRoute } from '@tanstack/react-router'
import { Group, Radio, Select, Stack, Text } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { MemberEditorForm } from '#/components/filler/MemberEditorForm'
import { RetreatRegistrationGateAlert } from '#/components/registration/RetreatRegistrationGateAlert'
import { useRegistrationRouteContext } from '#/components/registration/registrationRouteContext'
import type { Retreat } from '#/domain/retreat'
import { getRetreatSelfRegistrationGate } from '#/domain/retreatRegistrationGate'
import type { SanghaType } from '#/domain/types'
import { m } from '#/paraglide/messages'
import { fillerOrgUnitsQuery } from '#/query/fillerQueries'

export const Route = createFileRoute('/r/$token/member/new')({
  validateSearch: (search: Record<string, unknown>) => ({
    phone: typeof search.phone === 'string' ? search.phone : '',
  }),
  component: RegistrationMemberNewRoute,
})

/** Hệ phái retreats have no fixed org unit: the member picks one the retreat allows. */
function ParticipatingOrgUnitSelect({
  participating,
  sanghaType,
  value,
  onChange,
}: {
  participating: Retreat['participatingOrgUnitIds']
  sanghaType: SanghaType
  value: string | null
  onChange: (orgUnitId: string | null) => void
}) {
  const orgUnitsQuery = useQuery(fillerOrgUnitsQuery())
  const options = (orgUnitsQuery.data ?? [])
    .filter((unit) => (sanghaType === 'tang' ? unit.allowsTang : unit.allowsNi))
    .filter((unit) => participating === 'all' || participating.includes(unit.id))
    .map((unit) => ({ value: unit.id, label: unit.name }))

  return (
    <Select
      label={m.filler_org_label()}
      placeholder={m.filler_org_placeholder()}
      size="md"
      data={options}
      value={value}
      onChange={onChange}
      disabled={orgUnitsQuery.isPending}
      searchable
    />
  )
}

function RegistrationMemberNewRoute() {
  const { token, invite, retreat } = useRegistrationRouteContext()
  const { phone } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [sanghaType, setSanghaType] = useState<SanghaType | ''>('')
  const [pickedOrgUnitId, setPickedOrgUnitId] = useState<string | null>(null)
  const gateCode = getRetreatSelfRegistrationGate(retreat)

  if (gateCode) {
    return <RetreatRegistrationGateAlert gateCode={gateCode} />
  }

  const orgUnitId = invite.orgUnitId ?? pickedOrgUnitId

  return (
    <Stack gap="lg">
      <Radio.Group
        label={m.registration_member_new_sangha_label()}
        description={m.registration_member_new_sangha_hint()}
        value={sanghaType}
        onChange={(value) => {
          setSanghaType(value as SanghaType)
          setPickedOrgUnitId(null)
        }}
      >
        <Group mt="xs">
          <Radio value="tang" label={m.filler_type_tang()} />
          <Radio value="ni" label={m.filler_type_ni()} />
        </Group>
      </Radio.Group>

      {!sanghaType ? (
        <Text c="dimmed" size="sm">
          {m.registration_error_sangha_required()}
        </Text>
      ) : (
        <>
          {invite.orgUnitId ? null : (
            <ParticipatingOrgUnitSelect
              participating={retreat.participatingOrgUnitIds}
              sanghaType={sanghaType}
              value={pickedOrgUnitId}
              onChange={setPickedOrgUnitId}
            />
          )}
          {orgUnitId ? (
            <MemberEditorForm
              key={`new-${orgUnitId}-${sanghaType}-${phone}`}
              title={m.registration_member_new_title()}
              token={token}
              orgUnitId={orgUnitId}
              sanghaType={sanghaType}
              seedPhone={phone}
              status="draft"
              onCreated={(memberId) =>
                navigate({
                  to: '/r/$token/register/$memberId',
                  params: { token, memberId },
                })
              }
            />
          ) : null}
        </>
      )}
    </Stack>
  )
}
