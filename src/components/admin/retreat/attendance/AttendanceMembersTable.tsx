import { Button, Table, Text } from '@mantine/core'
import type { AttendanceMemberStat } from '#/domain/retreatAttendance'
import { m } from '#/paraglide/messages'
import { attendanceMemberLabel, formatAttendanceRate } from '../attendanceLabels'

/** Below this rate a member is flagged (spec: "Vị dưới 80%"). */
const LOW_RATE = 0.8

type AttendanceMembersTableProps = {
  members: readonly AttendanceMemberStat[]
  /** Finished retreats are view-only: no edit column. */
  readOnly: boolean
  onEdit: (member: AttendanceMemberStat) => void
}

export function AttendanceMembersTable({ members, readOnly, onEdit }: AttendanceMembersTableProps) {
  return (
    <Table.ScrollContainer minWidth={560}>
      <Table striped highlightOnHover withTableBorder>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{m.retreat_attendance_col_member()}</Table.Th>
            <Table.Th>{m.retreat_attendance_col_org()}</Table.Th>
            <Table.Th>{m.retreat_attendance_col_present()}</Table.Th>
            <Table.Th>{m.retreat_attendance_col_rate()}</Table.Th>
            {readOnly ? null : <Table.Th>{m.retreat_attendance_col_manual()}</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {members.map((member) => {
            const low = member.rate != null && member.rate < LOW_RATE
            return (
              <Table.Tr key={member.registrationId}>
                <Table.Td>
                  <Text size="sm" fw={600}>
                    {attendanceMemberLabel(member)}
                  </Text>
                  {member.theDanh ? (
                    <Text size="xs" c="dimmed">
                      {member.theDanh}
                    </Text>
                  ) : null}
                </Table.Td>
                <Table.Td>{member.orgUnitName}</Table.Td>
                <Table.Td>
                  {m.retreat_attendance_elapsed_of_total({
                    elapsed: member.presentCount,
                    total: member.elapsedCount,
                  })}
                </Table.Td>
                <Table.Td>
                  <Text size="sm" fw={low ? 700 : 400} c={low ? 'red' : undefined} data-low={low}>
                    {formatAttendanceRate(member.rate)}
                  </Text>
                </Table.Td>
                {readOnly ? null : (
                  <Table.Td>
                    <Button size="compact-sm" variant="subtle" onClick={() => onEdit(member)}>
                      {m.retreat_attendance_edit()}
                    </Button>
                  </Table.Td>
                )}
              </Table.Tr>
            )
          })}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  )
}
