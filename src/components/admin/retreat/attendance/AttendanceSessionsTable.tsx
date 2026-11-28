import { Anchor, Badge, Group, Progress, Table, Text } from '@mantine/core'
import type { AttendanceSessionSummary } from '#/domain/retreatAttendance'
import { pickCurrentSession } from '#/domain/retreatSessionPick'
import { m } from '#/paraglide/messages'
import {
  attendanceBuoiLabel,
  formatAttendanceRate,
  formatSessionDate,
  formatSessionTimes,
} from '../attendanceLabels'

type AttendanceSessionsTableProps = {
  sessions: readonly AttendanceSessionSummary[]
  onShowAbsent: (session: AttendanceSessionSummary) => void
}

export function AttendanceSessionsTable({ sessions, onShowAbsent }: AttendanceSessionsTableProps) {
  const runningId = pickCurrentSession(sessions, new Date().toISOString())?.id

  return (
    <Table.ScrollContainer minWidth={560}>
      <Table striped withTableBorder>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{m.retreat_attendance_col_date()}</Table.Th>
            <Table.Th>{m.retreat_attendance_col_session()}</Table.Th>
            <Table.Th>{m.retreat_attendance_col_present()}</Table.Th>
            <Table.Th>{m.retreat_attendance_col_rate()}</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {sessions.map((session) => (
            <Table.Tr key={session.id}>
              <Table.Td>{formatSessionDate(session.date)}</Table.Td>
              <Table.Td>
                <Group gap="xs" wrap="nowrap">
                  <Text size="sm">
                    {attendanceBuoiLabel(session.buoi)} · {formatSessionTimes(session)}
                  </Text>
                  {session.id === runningId ? (
                    <Badge size="sm" color="saffron" variant="light">
                      {m.retreat_attendance_session_running()}
                    </Badge>
                  ) : null}
                </Group>
              </Table.Td>
              <Table.Td>
                {session.elapsed ? `${session.presentCount} / ${session.totalCount}` : ''}
              </Table.Td>
              <Table.Td>
                {session.elapsed && session.rate != null ? (
                  <Group gap="xs" wrap="nowrap">
                    <Progress value={session.rate * 100} w={80} />
                    <Text size="sm">{formatAttendanceRate(session.rate)}</Text>
                  </Group>
                ) : null}
              </Table.Td>
              <Table.Td>
                {session.elapsed ? (
                  <Anchor
                    component="button"
                    type="button"
                    size="sm"
                    onClick={() => onShowAbsent(session)}
                  >
                    {m.retreat_attendance_absent_list()}
                  </Anchor>
                ) : null}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  )
}
