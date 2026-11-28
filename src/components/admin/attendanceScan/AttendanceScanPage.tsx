import { Alert, Loader, Select, Stack, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useAdminClaim } from '#/auth/useAdminClaim'
import { AdminDenied } from '#/components/admin/AdminDenied'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import { m } from '#/paraglide/messages'
import { attendanceAssignmentsQuery } from '#/query/retreatAttendanceQueries'
import { SCAN_INPUT_STYLES } from './attendanceScanInputStyles'
import { AttendanceScanBody } from './AttendanceScanBody'

/** The current session changes with the clock, so the header is refreshed while visible. */
const ASSIGNMENTS_REFETCH_MS = 60_000

/** `/admin/diem-danh`: any signed-in admin role; the Worker checks the assignment. */
export function AttendanceScanPage({ initialRetreatId }: { initialRetreatId?: string }) {
  const claim = useAdminClaim()
  const allowed = claim.status === 'admin'
  const assignments = useQuery({
    ...attendanceAssignmentsQuery(),
    enabled: allowed,
    refetchInterval: ASSIGNMENTS_REFETCH_MS,
  })
  const [chosenRetreatId, setChosenRetreatId] = useState<string | null>(null)

  if (claim.status === 'denied') return <AdminDenied />
  if (assignments.isError) return <QueryErrorAlert error={assignments.error} />
  if (!assignments.data) return <Loader aria-label="loading" />

  const items = assignments.data.items
  if (items.length === 0) {
    return <Alert color="gray">{m.retreat_attendance_no_assignment()}</Alert>
  }

  const wanted = chosenRetreatId ?? initialRetreatId
  const assignment = items.find((item) => item.retreatId === wanted) ?? items[0]

  return (
    <Stack gap="md" maw={480} mx="auto">
      <Title order={3}>{m.retreat_attendance_scan_title()}</Title>
      {items.length > 1 ? (
        <Select
          label={m.retreat_attendance_pick_retreat()}
          data={items.map((item) => ({ value: item.retreatId, label: item.name }))}
          value={assignment.retreatId}
          onChange={setChosenRetreatId}
          allowDeselect={false}
          styles={SCAN_INPUT_STYLES}
        />
      ) : null}
      <AttendanceScanBody key={assignment.retreatId} assignment={assignment} />
    </Stack>
  )
}
