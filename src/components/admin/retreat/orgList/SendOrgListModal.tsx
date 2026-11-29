import { Alert, Button, Group, Modal, Text } from '@mantine/core'
import { m } from '#/paraglide/messages'

export type SendOrgListModalProps = {
  opened: boolean
  loading: boolean
  error: string | null
  /** Approved registrations that go into the list. */
  approvedCount: number
  onClose: () => void
  onConfirm: () => void
}

export function SendOrgListModal({
  opened,
  loading,
  error,
  approvedCount,
  onClose,
  onConfirm,
}: SendOrgListModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={m.retreat_orglist_send_title()}
      closeOnClickOutside={!loading}
      closeOnEscape={!loading}
    >
      <Text>{m.retreat_orglist_send_body({ count: approvedCount })}</Text>
      {error && (
        <Alert color="red" role="alert" mt="md">
          {error}
        </Alert>
      )}
      <Group justify="flex-end" mt="md">
        <Button variant="default" disabled={loading} onClick={onClose}>
          {m.retreat_review_modal_dismiss()}
        </Button>
        <Button loading={loading} onClick={onConfirm}>
          {m.retreat_orglist_send_confirm()}
        </Button>
      </Group>
    </Modal>
  )
}
