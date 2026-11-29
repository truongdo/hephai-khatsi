import { Alert, Button, Card, Group, Loader, Stack, Text, Title } from '@mantine/core'
import { formatDateRange, formatGmt7Date } from '#/components/admin/retreat/retreatLabels'
import { m } from '#/paraglide/messages'
import type { PublicOpenRetreatItem } from '#/repositories/publicRetreatRepo'

export type RetreatPortalOpenListProps = {
  items: PublicOpenRetreatItem[]
  loading?: boolean
  error?: string | null
  onRegister: (retreatId: string) => void
  onLookupMine: () => void
}

export function RetreatPortalOpenList({
  items,
  loading = false,
  error = null,
  onRegister,
  onLookupMine,
}: RetreatPortalOpenListProps) {
  return (
    <Stack gap="md">
      <Title order={1}>{m.retreat_portal_title()}</Title>
      <Title order={2} size="h4">
        {m.retreat_portal_open_title()}
      </Title>

      {error ? <Alert color="red">{error}</Alert> : null}
      {loading ? <Loader aria-label="loading" /> : null}
      {!loading && !error && items.length === 0 ? (
        <Text c="dimmed">{m.retreat_portal_open_empty()}</Text>
      ) : null}

      {items.map((retreat) => (
        <Card key={retreat.id} withBorder padding="md">
          <Group justify="space-between" align="center" wrap="nowrap">
            <Stack gap={2}>
              <Text fw={600}>{retreat.name}</Text>
              <Text size="sm" c="dimmed">
                {formatDateRange(retreat.thoiGianBatDau, retreat.thoiGianKetThuc)}
              </Text>
              {retreat.diaDiem ? (
                <Text size="sm" c="dimmed">
                  {retreat.diaDiem}
                </Text>
              ) : null}
              <Text size="sm" c="dimmed">
                {m.retreat_portal_open_deadline({ date: formatGmt7Date(retreat.dangKyDongLuc) })}
              </Text>
            </Stack>
            <Button size="md" onClick={() => onRegister(retreat.id)}>
              {m.retreat_portal_register()}
            </Button>
          </Group>
        </Card>
      ))}

      <Button variant="default" size="md" onClick={onLookupMine}>
        {m.retreat_portal_lookup_mine()}
      </Button>
    </Stack>
  )
}
