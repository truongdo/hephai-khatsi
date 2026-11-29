import { Alert, Button, Group, Modal, Textarea } from '@mantine/core'
import { useState } from 'react'
import { m } from '#/paraglide/messages'

export type RejectRegistrationsModalProps = {
  opened: boolean
  loading: boolean
  error: string | null
  onClose: () => void
  onConfirm: (reason: string) => void
}

/** The reason is optional (R15 / 6.3); the modal's content unmounts on close, so it starts empty. */
function RejectForm({
  loading,
  error,
  onClose,
  onConfirm,
}: Omit<RejectRegistrationsModalProps, 'opened'>) {
  const [reason, setReason] = useState('')
  return (
    <>
      <Textarea
        label={m.admin_retreat_registrations_reject_reason_label()}
        value={reason}
        onChange={(event) => setReason(event.currentTarget.value)}
        minRows={3}
        data-autofocus
      />
      {error && (
        <Alert color="red" role="alert" mt="md">
          {error}
        </Alert>
      )}
      <Group justify="flex-end" mt="md">
        <Button variant="default" disabled={loading} onClick={onClose}>
          {m.retreat_review_modal_dismiss()}
        </Button>
        <Button color="red" loading={loading} onClick={() => onConfirm(reason)}>
          {m.admin_retreat_registrations_reject_confirm()}
        </Button>
      </Group>
    </>
  )
}

export function RejectRegistrationsModal({ opened, ...form }: RejectRegistrationsModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={form.onClose}
      title={m.admin_retreat_registrations_reject_title()}
      closeOnClickOutside={!form.loading}
      closeOnEscape={!form.loading}
    >
      <RejectForm {...form} />
    </Modal>
  )
}
