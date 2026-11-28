import { Alert, Button, Group, Modal, Textarea } from '@mantine/core'
import { useState } from 'react'
import { m } from '#/paraglide/messages'

export type ReturnOrgListModalProps = {
  opened: boolean
  loading: boolean
  error: string | null
  /** Name of the Giáo đoàn whose list is returned. */
  orgUnitName: string
  onClose: () => void
  onConfirm: (note: string) => void
}

/** The note is required (R19); the modal's content unmounts on close, so it starts empty. */
function ReturnForm({
  loading,
  error,
  onClose,
  onConfirm,
}: Omit<ReturnOrgListModalProps, 'opened' | 'orgUnitName'>) {
  const [note, setNote] = useState('')
  return (
    <>
      <Textarea
        label={m.retreat_orglist_return_note_label()}
        value={note}
        onChange={(event) => setNote(event.currentTarget.value)}
        minRows={3}
        required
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
        <Button
          color="red"
          loading={loading}
          disabled={!note.trim()}
          onClick={() => onConfirm(note)}
        >
          {m.retreat_orglist_return_confirm()}
        </Button>
      </Group>
    </>
  )
}

export function ReturnOrgListModal({ opened, orgUnitName, ...form }: ReturnOrgListModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={form.onClose}
      title={m.retreat_orglist_return_title({ name: orgUnitName })}
      closeOnClickOutside={!form.loading}
      closeOnEscape={!form.loading}
    >
      <ReturnForm {...form} />
    </Modal>
  )
}
