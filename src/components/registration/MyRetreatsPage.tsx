import { Alert, Badge, Button, Card, Group, Loader, Stack, Text, Title } from '@mantine/core'
import { formatDateRange, formatGmt7Date } from '#/components/admin/retreat/retreatLabels'
import { CertificateDownload } from '#/components/registration/myRetreats/CertificateDownload'
import { ElectronicCard } from '#/components/registration/myRetreats/ElectronicCard'
import type { MemberRegistrationDisplayStatus } from '#/domain/memberRegistrationDisplay'
import { m } from '#/paraglide/messages'
import type { MyRetreatListItem } from '#/repositories/publicRetreatRepo'

export type MyRetreatsPageProps = {
  items: MyRetreatListItem[]
  sessionToken?: string
  onCancel?: (registrationId: string) => void
  cancellingId?: string | null
  loading?: boolean
  error?: string | null
}

const STATUS_LABEL: Record<MemberRegistrationDisplayStatus, () => string> = {
  pending: m.retreat_portal_status_pending,
  approved: m.retreat_portal_status_approved,
  rejected: m.retreat_portal_status_rejected,
  cancelled: m.retreat_portal_status_cancelled,
  official: m.retreat_portal_status_official,
  not_official: m.retreat_portal_status_not_official,
  withdrawn: m.retreat_portal_status_withdrawn,
  completed: m.retreat_portal_status_completed,
  not_passed: m.retreat_portal_status_not_passed,
}

const STATUS_COLOR: Record<MemberRegistrationDisplayStatus, string> = {
  pending: 'saffron',
  approved: 'teal',
  rejected: 'clay',
  cancelled: 'gray',
  official: 'teal',
  not_official: 'gray',
  withdrawn: 'gray',
  completed: 'teal',
  not_passed: 'clay',
}

function MyRetreatCard({
  item,
  sessionToken,
  onCancel,
  cancelling,
}: {
  item: MyRetreatListItem
  sessionToken?: string
  onCancel?: (registrationId: string) => void
  cancelling: boolean
}) {
  const { registration, retreat, displayStatus } = item
  return (
    <Card withBorder padding="md">
      <Stack gap="xs">
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <Text fw={600}>{retreat.name}</Text>
          <Badge color={STATUS_COLOR[displayStatus]} variant="light">
            {STATUS_LABEL[displayStatus]()}
          </Badge>
        </Group>
        <Text size="sm" c="dimmed">
          {formatDateRange(retreat.thoiGianBatDau, retreat.thoiGianKetThuc)}
        </Text>
        <Text size="sm">
          {m.retreat_portal_registered_at({ date: formatGmt7Date(registration.createdAt) })}
        </Text>
        {registration.room ? (
          <Text size="sm">{m.retreat_portal_room({ room: registration.room })}</Text>
        ) : null}
        {registration.status === 'pending' && onCancel ? (
          <Button
            variant="subtle"
            color="red"
            size="compact-sm"
            px={0}
            style={{ alignSelf: 'flex-start' }}
            loading={cancelling}
            onClick={() => onCancel(registration.id)}
          >
            {m.retreat_portal_cancel()}
          </Button>
        ) : null}
        {sessionToken ? <ElectronicCard item={item} /> : null}
        {sessionToken ? <CertificateDownload item={item} sessionToken={sessionToken} /> : null}
      </Stack>
    </Card>
  )
}

export function MyRetreatsPage({
  items,
  sessionToken,
  onCancel,
  cancellingId = null,
  loading = false,
  error = null,
}: MyRetreatsPageProps) {
  return (
    <Stack gap="md">
      <Title order={2}>{m.retreat_portal_mine_title()}</Title>
      {error ? <Alert color="red">{error}</Alert> : null}
      {loading ? <Loader aria-label="loading" /> : null}
      {!loading && !error && items.length === 0 ? (
        <Text c="dimmed">{m.retreat_portal_list_empty()}</Text>
      ) : null}
      {items.map((item) => (
        <MyRetreatCard
          key={item.registration.id}
          item={item}
          sessionToken={sessionToken}
          onCancel={onCancel}
          cancelling={cancellingId === item.registration.id}
        />
      ))}
    </Stack>
  )
}
