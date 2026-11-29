import { Paper, SimpleGrid, Text } from '@mantine/core'
import type { AttendanceStats } from '#/domain/retreatAttendance'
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

export function AttendanceStatsStrip({ stats }: { stats: AttendanceStats }) {
  return (
    <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
      <Stat label={m.retreat_attendance_stat_official()} value={stats.officialCount} />
      <Stat
        label={m.retreat_attendance_stat_elapsed()}
        value={m.retreat_attendance_elapsed_of_total({
          elapsed: stats.elapsedSessionCount,
          total: stats.totalSessionCount,
        })}
      />
      <Stat
        label={m.retreat_attendance_stat_average()}
        value={formatAttendanceRate(stats.averageRate) || '–'}
      />
      <Stat label={m.retreat_attendance_stat_below()} value={stats.belowThresholdCount} />
    </SimpleGrid>
  )
}
