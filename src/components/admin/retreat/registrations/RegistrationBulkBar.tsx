import { Button, Group, Text } from '@mantine/core'
import { m } from '#/paraglide/messages'

export type RegistrationBulkBarProps = {
  count: number
  loading: boolean
  onApprove: () => void
  onReject: () => void
}

export function RegistrationBulkBar({ count, loading, onApprove, onReject }: RegistrationBulkBarProps) {
  return (
    <Group gap="sm" wrap="wrap">
      <Text size="sm" fw={600}>
        {m.admin_bulk_selected({ count })}
      </Text>
      <Button size="compact-md" loading={loading} onClick={onApprove}>
        {m.admin_retreat_registrations_approve()}
      </Button>
      <Button size="compact-md" color="red" variant="light" disabled={loading} onClick={onReject}>
        {m.admin_retreat_registrations_reject()}
      </Button>
    </Group>
  )
}
