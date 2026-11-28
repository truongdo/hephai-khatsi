import { Alert, Button, Group, Loader, Modal, Stack, Text } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { m } from '#/paraglide/messages'
import { finishPreviewQuery } from '#/query/retreatFinishQueries'

type FinishConfirmModalProps = {
  retreatId: string
  opened: boolean
  finishing: boolean
  error: string | null
  onClose: () => void
  onConfirm: () => void
}

/** R43: shows what finishing will write before the organizer confirms. */
export function FinishConfirmModal({
  retreatId,
  opened,
  finishing,
  error,
  onClose,
  onConfirm,
}: FinishConfirmModalProps) {
  const preview = useQuery({ ...finishPreviewQuery(retreatId), enabled: opened })
  const counts = preview.data?.preview

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={m.retreat_finish_confirm_title()}
      closeOnClickOutside={!finishing}
      closeOnEscape={!finishing}
    >
      <Stack gap="xs">
        {preview.isError ? <Alert color="red">{m.retreat_finish_error_preview()}</Alert> : null}
        {!counts && !preview.isError ? <Loader size="sm" aria-label="loading" /> : null}
        {counts ? (
          <>
            {counts.futureSessionCount > 0 ? (
              <Text>{m.retreat_finish_confirm_body_future({ count: counts.futureSessionCount })}</Text>
            ) : null}
            <Text>{m.retreat_finish_confirm_body_history({ count: counts.historyCount })}</Text>
            <Text>
              {m.retreat_finish_confirm_body_passed({
                passed: counts.passedCount,
                notPassed: counts.notPassedCount,
              })}
            </Text>
            {counts.certificateCount > 0 ? (
              <Text>{m.retreat_finish_confirm_body_certs({ count: counts.certificateCount })}</Text>
            ) : null}
            <Text c="dimmed" size="sm">
              {m.retreat_finish_confirm_irreversible()}
            </Text>
          </>
        ) : null}
        {error ? <Alert color="red">{error}</Alert> : null}
        <Group justify="flex-end" mt="sm">
          <Button variant="default" onClick={onClose} disabled={finishing}>
            {m.retreat_finish_confirm_cancel()}
          </Button>
          <Button color="red" loading={finishing} disabled={!counts} onClick={onConfirm}>
            {m.retreat_finish_confirm_ok()}
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
