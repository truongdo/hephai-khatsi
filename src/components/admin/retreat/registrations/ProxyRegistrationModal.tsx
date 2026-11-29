import { Alert, Button, Group, Loader, Modal, Radio, Stack, Text, TextInput } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  RetreatExtraAnswersFields,
  type RetreatExtraAnswer,
  type RetreatExtraAnswers,
} from '#/components/registration/RetreatExtraAnswersFields'
import type { AuthClaims } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import { m } from '#/paraglide/messages'
import { adminKeys } from '#/query/adminKeys'
import { retreatOrgListKeys } from '#/query/retreatOrgListKeys'
import { retreatRegistrationKeys } from '#/query/retreatRegistrationKeys'
import {
  MEMBER_SEARCH_MIN_LENGTH,
  registrationMemberSearchQuery,
} from '#/query/retreatRegistrationQueries'
import type { RegistrationMemberHit } from '#/repositories/retreatRegistrationRepo'
import { createRetreatRegistration } from '#/use-cases/createRetreatRegistration'
import { registrationErrorMessage } from './registrationErrors'
import {
  memberSubtitle,
  memberTitle,
  registrationStatusLabel,
} from './registrationLabels'

const SEARCH_DEBOUNCE_MS = 300

export type ProxyRegistrationModalProps = {
  opened: boolean
  onClose: () => void
  retreat: Retreat
  claims: AuthClaims
}

function hitDescription(hit: RegistrationMemberHit): string {
  const registered = hit.registrationStatus
    ? m.retreat_review_proxy_registered({ status: registrationStatusLabel(hit.registrationStatus) })
    : null
  return [memberSubtitle(hit), hit.orgUnitName, registered].filter(Boolean).join(' · ')
}

function MemberHits({
  retreatId,
  q,
  selectedId,
  onSelect,
}: {
  retreatId: string
  q: string
  selectedId: string | null
  onSelect: (hit: RegistrationMemberHit) => void
}) {
  const search = useQuery(registrationMemberSearchQuery(retreatId, q))

  if (q.length < MEMBER_SEARCH_MIN_LENGTH) return null
  if (search.isPending) return <Loader size="sm" aria-label="loading" />
  if (search.isError) {
    return (
      <Alert color="red" role="alert">
        {registrationErrorMessage(search.error)}
      </Alert>
    )
  }
  if (search.data.items.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        {m.retreat_review_proxy_no_results()}
      </Text>
    )
  }
  return (
    <Radio.Group
      label={m.admin_retreat_registrations_proxy_pick_member()}
      value={selectedId}
      onChange={(id) => {
        const hit = search.data.items.find((item) => item.id === id)
        if (hit) onSelect(hit)
      }}
    >
      <Stack gap="xs" mt="xs">
        {search.data.items.map((hit) => (
          <Radio
            key={hit.id}
            value={hit.id}
            label={memberTitle(hit)}
            description={hitDescription(hit)}
            // One registration per member and retreat (R8); cancel it first to register again.
            disabled={hit.registrationStatus !== null}
          />
        ))}
      </Stack>
    </Radio.Group>
  )
}

/** Its state lives here, so closing the modal (which unmounts it) resets the form. */
function ProxyRegistrationForm({
  retreat,
  claims,
  onClose,
}: Omit<ProxyRegistrationModalProps, 'opened'>) {
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const [debouncedText] = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS)
  const [member, setMember] = useState<RegistrationMemberHit | null>(null)
  const [answers, setAnswers] = useState<RetreatExtraAnswers>({})

  const register = useMutation({
    mutationFn: () => {
      if (!member) throw new Error('No member picked')
      return createRetreatRegistration({
        claims,
        retreat,
        memberId: member.id,
        extraAnswers: answers,
      })
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: retreatRegistrationKeys.all(retreat.id) }),
        // The org list counts decide whether the list can be sent.
        queryClient.invalidateQueries({ queryKey: retreatOrgListKeys.byRetreat(retreat.id) }),
        // The retreats list shows the registration count.
        queryClient.invalidateQueries({ queryKey: [...adminKeys.all, 'retreats'] }),
      ])
      onClose()
    },
  })

  const setAnswer = (key: string, value: RetreatExtraAnswer | undefined) =>
    setAnswers((prev) => {
      const next = { ...prev }
      if (value === undefined) delete next[key]
      else next[key] = value
      return next
    })

  const missingRequired = retreat.extraFields.some(
    (field) => field.required && answers[field.key] === undefined,
  )
  return (
    <Stack gap="md">
      <TextInput
        label={m.retreat_review_proxy_search_label()}
        value={text}
        onChange={(event) => {
          setText(event.currentTarget.value)
          // The picked member may not be in the new results.
          setMember(null)
        }}
        data-autofocus
      />
      <MemberHits
        retreatId={retreat.id}
        q={debouncedText}
        selectedId={member?.id ?? null}
        onSelect={setMember}
      />
      {member && (
        <RetreatExtraAnswersFields fields={retreat.extraFields} values={answers} onChange={setAnswer} />
      )}
      {register.isError && (
        <Alert color="red" role="alert">
          {registrationErrorMessage(register.error)}
        </Alert>
      )}
      <Group justify="flex-end">
        <Button variant="default" disabled={register.isPending} onClick={onClose}>
          {m.retreat_review_modal_dismiss()}
        </Button>
        <Button
          loading={register.isPending}
          disabled={!member || missingRequired}
          onClick={() => register.mutate()}
        >
          {m.admin_retreat_registrations_proxy_submit()}
        </Button>
      </Group>
    </Stack>
  )
}

export function ProxyRegistrationModal({ opened, ...form }: ProxyRegistrationModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={form.onClose}
      title={m.admin_retreat_registrations_proxy_title()}
      size="lg"
    >
      <ProxyRegistrationForm {...form} />
    </Modal>
  )
}
