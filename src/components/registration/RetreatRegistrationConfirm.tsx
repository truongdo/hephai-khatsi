import { Alert, Button, Center, Loader, Stack, Text, Title } from '@mantine/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { DomainError, isDomainError } from '#/domain/errors'
import { PUBLIC_INVITE_ID } from '#/domain/invite'
import { memberProfileReadyForRegistration } from '#/domain/memberProfileReady'
import { getRetreatSelfRegistrationGate } from '#/domain/retreatRegistrationGate'
import { retreatRegistrationId } from '#/domain/retreatRegistration'
import type { Retreat } from '#/domain/retreat'
import type { Member } from '#/domain/types'
import { m } from '#/paraglide/messages'
import { publicRetreatKeys } from '#/query/publicRetreatKeys'
import { publicRegistrationQuery } from '#/query/registrationQueries'
import { registrationKeys } from '#/query/registrationKeys'
import { clearMemberSession, getMemberSession } from '#/use-cases/memberSessionStorage'
import { registerMyRetreat } from '#/use-cases/registerMyRetreat'
import { MemberRegistrationSummary } from './MemberRegistrationSummary'
import {
  RetreatExtraAnswersFields,
  type RetreatExtraAnswers,
} from './RetreatExtraAnswersFields'
import { RetreatRegistrationGateAlert } from './RetreatRegistrationGateAlert'
import { RetreatRegistrationStatus } from './RetreatRegistrationStatus'

export type RetreatRegistrationConfirmProps = {
  retreat: Retreat
  member: Member
  /** Called after a successful registration instead of showing the success alert. */
  onRegistered?: () => void
  /** The member session is missing or expired (it has been cleared). */
  onSessionExpired?: () => void
}

function registrationErrorMessage(err: unknown): string {
  if (isDomainError(err)) {
    switch (err.code) {
      case 'ALREADY_EXISTS':
        return m.registration_error_duplicate()
      case 'INVALID_STATUS':
        return m.registration_gate_closed()
      case 'INVALID_INPUT':
        if (err.message.includes('window')) return m.registration_gate_window()
        if (err.message.includes('Self registration')) return m.registration_gate_quyen()
        return m.registration_error_generic()
      default:
        return m.registration_error_generic()
    }
  }
  return m.registration_error_generic()
}

export function RetreatRegistrationConfirm({
  retreat,
  member,
  onRegistered,
  onSessionExpired,
}: RetreatRegistrationConfirmProps) {
  const queryClient = useQueryClient()
  const registrationId = retreatRegistrationId(retreat.id, member.id)
  const registrationQuery = useQuery(publicRegistrationQuery(registrationId))

  const [extraAnswers, setExtraAnswers] = useState<RetreatExtraAnswers>({})
  const [submitted, setSubmitted] = useState(false)

  const registerMutation = useMutation({
    mutationFn: () => {
      const session = getMemberSession()
      if (!session) throw new DomainError('UNAUTHORIZED', 'Member session missing')
      return registerMyRetreat({
        sessionToken: session.sessionToken,
        retreatId: retreat.id,
        extraAnswers,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: registrationKeys.registration(registrationId),
      })
      void queryClient.invalidateQueries({ queryKey: publicRetreatKeys.all })
      if (onRegistered) onRegistered()
      else setSubmitted(true)
    },
    onError: (err) => {
      if (isDomainError(err) && err.code === 'UNAUTHORIZED') {
        clearMemberSession()
        onSessionExpired?.()
      }
    },
  })

  if (registrationQuery.isPending) {
    return (
      <Center p="xl">
        <Loader aria-label="loading" />
      </Center>
    )
  }

  if (registrationQuery.isError) {
    return (
      <Alert color="red" role="alert">
        {m.registration_error_generic()}
      </Alert>
    )
  }

  // A cancelled registration can be made again.
  if (registrationQuery.data && registrationQuery.data.status !== 'cancelled' && !submitted) {
    return <RetreatRegistrationStatus registration={registrationQuery.data} member={member} />
  }

  const gateCode = getRetreatSelfRegistrationGate(retreat)

  if (gateCode) {
    return <RetreatRegistrationGateAlert gateCode={gateCode} />
  }

  if (submitted) {
    return (
      <Alert color="teal" title={m.registration_success_title()}>
        <Text>{m.registration_success_body()}</Text>
      </Alert>
    )
  }

  const profileReady = memberProfileReadyForRegistration(member)
  const missingRequired = retreat.extraFields.some(
    (field) => field.required && extraAnswers[field.key] === undefined,
  )

  return (
    <Stack gap="lg">
      <Title order={1}>{m.retreat_portal_register_title()}</Title>
      <Text fw={600}>{retreat.name}</Text>

      <MemberRegistrationSummary member={member} />

      {profileReady ? (
        <>
          <RetreatExtraAnswersFields
            fields={retreat.extraFields}
            values={extraAnswers}
            onChange={(key, value) =>
              setExtraAnswers((prev) => {
                const next = { ...prev }
                if (value === undefined) delete next[key]
                else next[key] = value
                return next
              })
            }
          />

          {registerMutation.isError ? (
            <Alert color="red" role="alert">
              {registrationErrorMessage(registerMutation.error)}
            </Alert>
          ) : null}

          <Button
            size="md"
            loading={registerMutation.isPending}
            disabled={missingRequired}
            onClick={() => registerMutation.mutate()}
          >
            {m.retreat_portal_submit()}
          </Button>
        </>
      ) : (
        <Button component="a" size="md" href={`/f/${PUBLIC_INVITE_ID}/edit/member/${member.id}`}>
          {m.retreat_portal_complete_profile()}
        </Button>
      )}
    </Stack>
  )
}
