import { Alert, Button, Group, Modal, Stack, Textarea } from '@mantine/core'
import { m } from '#/paraglide/messages'

export type WithdrawAttendeeModalProps = {
  opened: boolean
  loading: boolean
  error: string | null
  reason: string
  onReasonChange: (value: string) => void
  onClose: () => void
  onConfirm: () => void
}

export function WithdrawAttendeeModal({
  opened,
  loading,
  error,
  reason,
  onReasonChange,
  onClose,
  onConfirm,
}: WithdrawAttendeeModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={m.retreat_card_withdraw_title()}
      closeOnClickOutside={!loading}
      closeOnEscape={!loading}
    >
      <Stack>
        <Textarea
          label={m.retreat_card_withdraw_reason()}
          value={reason}
          onChange={(event) => onReasonChange(event.currentTarget.value)}
          minRows={3}
          disabled={loading}
          data-autofocus
        />
        {error ? (
          <Alert color="red" role="alert">
            {error}
          </Alert>
        ) : null}
        <Group justify="flex-end">
          <Button variant="default" disabled={loading} onClick={onClose}>
            {m.retreat_card_close()}
          </Button>
          <Button
            color="red"
            loading={loading}
            disabled={!reason.trim()}
            onClick={onConfirm}
          >
            {m.retreat_card_withdraw_confirm()}
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
