import { Alert, Button, Group, List, Modal, Text } from '@mantine/core'
import { m } from '#/paraglide/messages'
import type { ListOrgListsResult } from '#/repositories/retreatOrgListRepo'

export type FinalizeRetreatModalProps = {
  opened: boolean
  loading: boolean
  error: string | null
  /** Giáo đoàn with registrations whose list is not accepted (hệ phái retreat only). */
  notAcceptedOrgUnits: ListOrgListsResult['notAcceptedOrgUnits']
  onClose: () => void
  onConfirm: () => void
}

export function FinalizeRetreatModal({
  opened,
  loading,
  error,
  notAcceptedOrgUnits,
  onClose,
  onConfirm,
}: FinalizeRetreatModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={m.retreat_orglist_finalize_title()}
      closeOnClickOutside={!loading}
      closeOnEscape={!loading}
    >
      {notAcceptedOrgUnits.length > 0 && (
        <>
          <Text>{m.retreat_orglist_finalize_not_accepted()}</Text>
          <List mt="xs" mb="md" size="sm">
            {notAcceptedOrgUnits.map((unit) => (
              <List.Item key={unit.id}>{unit.name}</List.Item>
            ))}
          </List>
        </>
      )}
      <Text>{m.retreat_orglist_finalize_body()}</Text>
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
          {m.retreat_orglist_finalize_confirm()}
        </Button>
      </Group>
    </Modal>
  )
}
