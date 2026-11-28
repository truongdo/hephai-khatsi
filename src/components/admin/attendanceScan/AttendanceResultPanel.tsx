import { Alert, Stack, Text } from '@mantine/core'
import type { AttendanceScanResult, AttendanceScanStatus } from '#/domain/retreatAttendance'
import { attendanceMemberLabel } from '#/components/admin/retreat/attendanceLabels'
import { isoToGmt7Hm } from '#/domain/retreatSessionPick'
import { m } from '#/paraglide/messages'

export type ScanPanel =
  | { kind: 'result'; result: AttendanceScanResult }
  | { kind: 'error'; message: string }

const STATUS_COLOR: Record<AttendanceScanStatus, string> = {
  recorded: 'green',
  already: 'yellow',
  invalid: 'red',
  withdrawn: 'red',
  not_in_retreat: 'red',
}

function resultMessage(result: AttendanceScanResult, name: string): string {
  switch (result.status) {
    case 'recorded':
      return m.retreat_attendance_result_ok({ time: isoToGmt7Hm(result.recordedAt ?? '') })
    case 'already':
      return m.retreat_attendance_result_already({
        name,
        time: isoToGmt7Hm(result.alreadyAt ?? ''),
      })
    case 'invalid':
      return m.retreat_attendance_result_invalid()
    case 'withdrawn':
      return m.retreat_attendance_result_withdrawn()
    case 'not_in_retreat':
      return m.retreat_attendance_result_not_in_retreat()
  }
}

/** Outcome of the last scan or name mark: green recorded, yellow already, red otherwise. */
export function AttendanceResultPanel({ panel }: { panel: ScanPanel }) {
  if (panel.kind === 'error') {
    return (
      <Alert color="red" role="alert">
        {panel.message}
      </Alert>
    )
  }

  const { result } = panel
  const name = result.member ? attendanceMemberLabel(result.member) : ''
  return (
    <Alert color={STATUS_COLOR[result.status]} role="status" data-status={result.status}>
      <Stack gap={2}>
        {result.member ? (
          <>
            <Text fw={700}>{name}</Text>
            <Text size="sm">{result.member.orgUnitName}</Text>
          </>
        ) : null}
        <Text size="sm">{resultMessage(result, name)}</Text>
      </Stack>
    </Alert>
  )
}
