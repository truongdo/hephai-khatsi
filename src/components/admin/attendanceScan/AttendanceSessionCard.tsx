import { Anchor, Badge, Card, Group, Stack, Text } from '@mantine/core'
import {
  attendanceBuoiLabel,
  formatSessionDate,
  formatSessionTimes,
} from '#/components/admin/retreat/attendanceLabels'
import type { AttendanceSessionSummary } from '#/domain/retreatAttendance'
import { m } from '#/paraglide/messages'

type AttendanceSessionCardProps = {
  session: AttendanceSessionSummary
  onChangeSession: () => void
}

export function AttendanceSessionCard({ session, onChangeSession }: AttendanceSessionCardProps) {
  return (
    <Card withBorder padding="md">
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Stack gap={2}>
          <Text fw={700}>
            {attendanceBuoiLabel(session.buoi)} · {formatSessionDate(session.date)}
          </Text>
          <Text size="sm" c="dimmed">
            {formatSessionTimes(session)}
          </Text>
        </Stack>
        <Anchor component="button" type="button" size="sm" onClick={onChangeSession}>
          {m.retreat_attendance_change_session()}
        </Anchor>
      </Group>
      <Badge mt="sm" size="lg" variant="light" color="teal">
        {m.retreat_attendance_present_total({
          present: session.presentCount,
          total: session.totalCount,
        })}
      </Badge>
    </Card>
  )
}
