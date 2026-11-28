import { Modal, Stack, Text } from '@mantine/core'
import type { AttendanceAbsentMember, AttendanceSessionSummary } from '#/domain/retreatAttendance'
import { m } from '#/paraglide/messages'
import {
  attendanceBuoiLabel,
  attendanceMemberLabel,
  formatSessionDate,
} from '../attendanceLabels'

type AttendanceAbsentModalProps = {
  session: AttendanceSessionSummary | null
  absent: readonly AttendanceAbsentMember[]
  onClose: () => void
}

export function AttendanceAbsentModal({ session, absent, onClose }: AttendanceAbsentModalProps) {
  const title = session
    ? `${m.retreat_attendance_absent_list()} — ${attendanceBuoiLabel(session.buoi)} ${formatSessionDate(session.date)}`
    : m.retreat_attendance_absent_list()

  return (
    <Modal opened={session != null} onClose={onClose} title={title}>
      <Stack gap="xs">
        {absent.length === 0 ? (
          <Text c="dimmed">{m.retreat_attendance_absent_empty()}</Text>
        ) : (
          absent.map((member) => (
            <div key={member.registrationId}>
              <Text size="sm" fw={600}>
                {attendanceMemberLabel(member)}
              </Text>
              <Text size="xs" c="dimmed">
                {member.orgUnitName}
              </Text>
            </div>
          ))
        )}
      </Stack>
    </Modal>
  )
}
