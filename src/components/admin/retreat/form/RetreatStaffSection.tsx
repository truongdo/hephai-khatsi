import { Button, Group, Loader, Stack, Table, Text, TextInput } from '@mantine/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { memo, useState } from 'react'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import type { EditableRetreatFieldGroup } from '#/domain/retreatLifecycle'
import { m } from '#/paraglide/messages'
import { adminKeys } from '#/query/adminKeys'
import { retreatStaffQuery } from '#/query/adminQueries'
import { retreatRepo } from '#/repositories/retreatRepo'
import { RetreatFormSection } from './RetreatFormSection'
import type { SetRetreatFormDraft } from './retreatFormDraft'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function StaffEmailPanel({
  emails,
  disabled,
  pending,
  errorMessage,
  onAdd,
  onRemove,
}: {
  emails: readonly string[]
  disabled: boolean
  pending: boolean
  errorMessage?: string
  onAdd: (email: string) => void
  onRemove: (email: string) => void
}) {
  const [email, setEmail] = useState('')
  const [invalid, setInvalid] = useState(false)

  const submit = () => {
    const value = email.trim().toLowerCase()
    if (!EMAIL_RE.test(value)) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setEmail('')
    if (!emails.includes(value)) onAdd(value)
  }

  return (
    <Stack gap="sm">
      {emails.length > 0 && (
        <Table verticalSpacing="xs">
          <Table.Tbody>
            {emails.map((item) => (
              <Table.Tr key={item}>
                <Table.Td>{item}</Table.Td>
                <Table.Td w={80}>
                  <Button
                    variant="subtle"
                    color="red"
                    size="compact-sm"
                    aria-label={`${m.retreat_form_remove()} ${item}`}
                    onClick={() => onRemove(item)}
                    disabled={disabled || pending}
                  >
                    {m.retreat_form_remove()}
                  </Button>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
      <Group align="flex-start" wrap="wrap">
        <TextInput
          aria-label={m.retreat_form_staff_email()}
          placeholder={m.retreat_form_staff_email()}
          type="email"
          value={email}
          onChange={(event) => setEmail(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            submit()
          }}
          error={invalid ? m.retreat_form_error_staff_email_invalid() : undefined}
          disabled={disabled}
          w={{ base: '100%', sm: 320 }}
        />
        <Button
          variant="light"
          onClick={submit}
          loading={pending}
          disabled={disabled}
        >
          {m.retreat_form_staff_add()}
        </Button>
      </Group>
      {errorMessage && (
        <Text c="red" size="sm" role="alert">
          {errorMessage}
        </Text>
      )}
    </Stack>
  )
}

/** Edit mode: each add / remove is its own request against the saved retreat. */
function SavedStaffPanel({
  retreatId,
  disabled,
}: {
  retreatId: string
  disabled: boolean
}) {
  const queryClient = useQueryClient()
  const staff = useQuery(retreatStaffQuery(retreatId))

  const refreshStaff = () =>
    queryClient.invalidateQueries({ queryKey: adminKeys.retreatStaff(retreatId) })

  const addMutation = useMutation({
    mutationFn: (email: string) => retreatRepo.addStaff(retreatId, email),
    onSuccess: refreshStaff,
  })
  const removeMutation = useMutation({
    mutationFn: (email: string) => retreatRepo.removeStaff(retreatId, email),
    onSuccess: refreshStaff,
  })

  if (staff.isPending) return <Loader size="sm" aria-label="loading" />
  if (staff.isError) return <QueryErrorAlert error={staff.error} />

  return (
    <StaffEmailPanel
      emails={staff.data.map((member) => member.email)}
      disabled={disabled}
      pending={addMutation.isPending || removeMutation.isPending}
      errorMessage={addMutation.error?.message ?? removeMutation.error?.message}
      onAdd={(email) => addMutation.mutate(email)}
      onRemove={(email) => removeMutation.mutate(email)}
    />
  )
}

export const RetreatStaffSection = memo(function RetreatStaffSection({
  editable,
  retreatId,
  staffEmails,
  setDraft,
}: {
  editable: EditableRetreatFieldGroup
  /** Set in edit mode; a retreat being created has no id yet. */
  retreatId?: string
  staffEmails: string[]
  setDraft: SetRetreatFormDraft
}) {
  const disabled = editable === 'none'

  return (
    <RetreatFormSection title={m.retreat_form_section_staff()}>
      {retreatId ? (
        <SavedStaffPanel retreatId={retreatId} disabled={disabled} />
      ) : (
        <StaffEmailPanel
          emails={staffEmails}
          disabled={disabled}
          pending={false}
          onAdd={(email) =>
            setDraft((current) => ({
              ...current,
              staffEmails: [...current.staffEmails, email],
            }))
          }
          onRemove={(email) =>
            setDraft((current) => ({
              ...current,
              staffEmails: current.staffEmails.filter((item) => item !== email),
            }))
          }
        />
      )}
    </RetreatFormSection>
  )
})
