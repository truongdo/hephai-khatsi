import { Paper, SimpleGrid, Text } from '@mantine/core'
import type { FinishSummary } from '#/repositories/retreatFinishRepo'
import { m } from '#/paraglide/messages'
import { formatAttendanceRate } from '../attendanceLabels'

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <Paper withBorder p="sm" radius="md">
      <Text fz={24} fw={700} lh={1.2}>
        {value}
      </Text>
      <Text size="sm" c="dimmed">
        {label}
      </Text>
    </Paper>
  )
}

export function FinishStatsStrip({ summary }: { summary: FinishSummary }) {
  return (
    <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
      <Stat label={m.retreat_finish_stat_registered()} value={summary.registeredCount} />
      <Stat label={m.retreat_finish_stat_approved()} value={summary.approvedCount} />
      <Stat label={m.retreat_finish_stat_official()} value={summary.officialCount} />
      <Stat label={m.retreat_finish_stat_present()} value={summary.presentCount} />
      <Stat label={m.retreat_finish_stat_passed()} value={summary.passedCount} />
      <Stat label={m.retreat_finish_stat_certs()} value={summary.certificateCount} />
      <Stat
        label={m.retreat_finish_stat_average()}
        value={formatAttendanceRate(summary.averageRate) || '–'}
      />
    </SimpleGrid>
  )
}
