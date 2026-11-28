import { Alert, Button, Select, Stack } from '@mantine/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  attendanceBuoiLabel,
  formatSessionTimes,
} from '#/components/admin/retreat/attendanceLabels'
import type { AttendanceAssignment, AttendanceScanResult } from '#/domain/retreatAttendance'
import { m } from '#/paraglide/messages'
import { attendanceAssignmentsQuery } from '#/query/retreatAttendanceQueries'
import { scanRetreatAttendance } from '#/use-cases/scanRetreatAttendance'
import { applyAttendanceCounts } from './applyAttendanceCounts'
import { attendanceErrorKind, attendanceErrorMessage } from './attendanceScanError'
import { SCAN_INPUT_STYLES } from './attendanceScanInputStyles'
import { AttendanceCamera } from './AttendanceCamera'
import { AttendanceNameSearchModal } from './AttendanceNameSearchModal'
import { AttendanceResultPanel, type ScanPanel } from './AttendanceResultPanel'
import { AttendanceSessionCard } from './AttendanceSessionCard'

/** The same card scanned again within this window is ignored (camera sees it many times). */
const SAME_TOKEN_DEBOUNCE_MS = 2000

/** Scan screen of one retreat; remount (`key={retreatId}`) when the retreat changes. */
export function AttendanceScanBody({ assignment }: { assignment: AttendanceAssignment }) {
  const queryClient = useQueryClient()
  const { retreatId, todaySessions } = assignment
  const [chosenSessionId, setChosenSessionId] = useState<string | null>(null)
  const [pickingSession, setPickingSession] = useState(false)
  const [panel, setPanel] = useState<ScanPanel | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const lastScan = useRef<{ token: string; at: number } | null>(null)

  const sessionId = chosenSessionId ?? assignment.currentSessionId
  const session = todaySessions.find((item) => item.id === sessionId) ?? null

  const showResult = (result: AttendanceScanResult, forSessionId: string) => {
    if (result.status === 'recorded' || result.status === 'already') {
      queryClient.setQueryData(attendanceAssignmentsQuery().queryKey, (data) =>
        applyAttendanceCounts(data, { retreatId, sessionId: forSessionId }, result),
      )
    }
    setPanel({ kind: 'result', result })
  }

  const scan = useMutation({
    mutationFn: (input: { sessionId: string; qrToken: string }) =>
      scanRetreatAttendance({ retreatId, ...input }),
    onSuccess: (result, input) => showResult(result, input.sessionId),
    onError: (error) =>
      setPanel({
        kind: 'error',
        message: attendanceErrorMessage(attendanceErrorKind(error)),
      }),
  })

  const handleDecode = (qrToken: string) => {
    if (!sessionId) return
    const now = Date.now()
    const previous = lastScan.current
    if (previous && previous.token === qrToken && now - previous.at < SAME_TOKEN_DEBOUNCE_MS) return
    lastScan.current = { token: qrToken, at: now }
    // Never queue: an offline scan is reported and must be scanned again (AC35).
    if (!navigator.onLine) {
      setPanel({ kind: 'error', message: attendanceErrorMessage('offline') })
      return
    }
    scan.mutate({ sessionId, qrToken })
  }

  const showPicker = session == null || pickingSession

  return (
    <Stack gap="md">
      {session ? (
        <AttendanceSessionCard session={session} onChangeSession={() => setPickingSession(true)} />
      ) : (
        <Alert color="yellow">{m.retreat_attendance_no_current_session()}</Alert>
      )}
      {showPicker ? (
        <Select
          label={m.retreat_attendance_pick_session()}
          data={todaySessions.map((item) => ({
            value: item.id,
            label: `${attendanceBuoiLabel(item.buoi)} ${formatSessionTimes(item)}`,
          }))}
          value={sessionId}
          onChange={(value) => {
            setChosenSessionId(value)
            setPickingSession(false)
          }}
          allowDeselect={false}
          styles={SCAN_INPUT_STYLES}
        />
      ) : null}
      <AttendanceCamera active={session != null && !searchOpen} onDecode={handleDecode} />
      {scan.isPending ? <Alert color="blue">{m.retreat_attendance_scanning()}</Alert> : null}
      {panel ? <AttendanceResultPanel panel={panel} /> : null}
      <Button
        variant="default"
        size="md"
        leftSection={<Search size={18} />}
        disabled={session == null || scan.isPending}
        onClick={() => setSearchOpen(true)}
      >
        {m.retreat_attendance_search_button()}
      </Button>
      {session ? (
        <AttendanceNameSearchModal
          opened={searchOpen}
          onClose={() => setSearchOpen(false)}
          retreatId={retreatId}
          sessionId={session.id}
          onMarked={(result) => showResult(result, session.id)}
        />
      ) : null}
    </Stack>
  )
}
