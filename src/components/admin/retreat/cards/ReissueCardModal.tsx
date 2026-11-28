import { Alert, Button, Group, Modal, Text } from '@mantine/core'
import { m } from '#/paraglide/messages'

export type ReissueCardModalProps = {
  opened: boolean
  loading: boolean
  error: string | null
  onClose: () => void
  onConfirm: () => void
}

export function ReissueCardModal({
  opened,
  loading,
  error,
  onClose,
  onConfirm,
}: ReissueCardModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={m.retreat_card_reissue_title()}
      closeOnClickOutside={!loading}
      closeOnEscape={!loading}
    >
      <Text>{m.retreat_card_reissue_body()}</Text>
      {error ? (
        <Alert color="red" role="alert" mt="md">
          {error}
        </Alert>
      ) : null}
      <Group justify="flex-end" mt="md">
        <Button variant="default" disabled={loading} onClick={onClose}>
          {m.retreat_card_close()}
        </Button>
        <Button loading={loading} onClick={onConfirm}>
          {m.retreat_card_reissue_confirm()}
        </Button>
      </Group>
    </Modal>
  )
}
