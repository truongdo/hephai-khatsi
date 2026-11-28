import { Paper, Skeleton, SimpleGrid, Text } from '@mantine/core'
import { m } from '#/paraglide/messages'
import type { RegistrationStats } from '#/repositories/retreatRegistrationRepo'

function Stat({ label, value }: { label: string; value: number | undefined }) {
  return (
    <Paper withBorder p="sm" radius="md">
      {value === undefined ? (
        <Skeleton height={28} width={48} />
      ) : (
        <Text fz={24} fw={700} lh={1.2}>
          {value}
        </Text>
      )}
      <Text size="sm" c="dimmed">
        {label}
      </Text>
    </Paper>
  )
}

/** Counts of the viewer's scope (the Worker scopes them); skeletons until the first page is in. */
export function RegistrationStatsStrip({ stats }: { stats: RegistrationStats | null }) {
  return (
    <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
      <Stat label={m.retreat_review_stat_total()} value={stats?.total} />
      <Stat label={m.retreat_review_stat_pending()} value={stats?.pending} />
      <Stat label={m.retreat_review_stat_approved()} value={stats?.approved} />
      <Stat label={m.retreat_review_stat_rejected()} value={stats?.rejected} />
    </SimpleGrid>
  )
}
