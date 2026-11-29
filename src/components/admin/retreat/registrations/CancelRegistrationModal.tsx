import { Alert, Button, Group, Modal, Text } from '@mantine/core'
import { m } from '#/paraglide/messages'

export type CancelRegistrationModalProps = {
  opened: boolean
  loading: boolean
  error: string | null
  onClose: () => void
  onConfirm: () => void
}

export function CancelRegistrationModal({
  opened,
  loading,
  error,
  onClose,
  onConfirm,
}: CancelRegistrationModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={m.retreat_review_cancel_title()}
      closeOnClickOutside={!loading}
      closeOnEscape={!loading}
    >
      <Text>{m.retreat_review_cancel_body()}</Text>
      {error && (
        <Alert color="red" role="alert" mt="md">
          {error}
        </Alert>
      )}
      <Group justify="flex-end" mt="md">
        <Button variant="default" disabled={loading} onClick={onClose}>
          {m.retreat_review_modal_dismiss()}
        </Button>
        <Button color="red" loading={loading} onClick={onConfirm}>
          {m.retreat_review_cancel_confirm()}
        </Button>
      </Group>
    </Modal>
  )
}
