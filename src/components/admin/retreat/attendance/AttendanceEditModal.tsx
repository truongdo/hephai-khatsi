import { Alert, Button, Group, Modal, Stack, Switch } from '@mantine/core'
import { useState } from 'react'
import type { AttendanceMemberStat, AttendanceSessionSummary } from '#/domain/retreatAttendance'
import { m } from '#/paraglide/messages'
import {
  attendanceBuoiLabel,
  attendanceMemberLabel,
  formatSessionDate,
} from '../attendanceLabels'

export type AttendanceChange = { sessionId: string; present: boolean }

type AttendanceEditModalProps = {
  member: AttendanceMemberStat | null
  /** Sessions that already took place; future ones cannot be edited. */
  elapsedSessions: readonly AttendanceSessionSummary[]
  saving: boolean
  error: string | null
  onClose: () => void
  onSave: (member: AttendanceMemberStat, changes: AttendanceChange[]) => void
}

export function AttendanceEditModal({ member, ...rest }: AttendanceEditModalProps) {
  return (
    <Modal
      opened={member != null}
      onClose={rest.onClose}
      title={member ? `${m.retreat_attendance_edit_title()} — ${attendanceMemberLabel(member)}` : ''}
    >
      {member ? <EditForm key={member.registrationId} member={member} {...rest} /> : null}
    </Modal>
  )
}

function EditForm({
  member,
  elapsedSessions,
  saving,
  error,
  onClose,
  onSave,
}: Omit<AttendanceEditModalProps, 'member'> & { member: AttendanceMemberStat }) {
  const [draft, setDraft] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      elapsedSessions.map((session) => [session.id, member.bySession[session.id] ?? false]),
    ),
  )

  const save = () => {
    const changes = elapsedSessions
      .filter((session) => draft[session.id] !== (member.bySession[session.id] ?? false))
      .map((session) => ({ sessionId: session.id, present: draft[session.id] }))
    if (changes.length === 0) onClose()
    else onSave(member, changes)
  }

  return (
    <Stack gap="sm">
      {elapsedSessions.map((session) => (
        <Switch
          key={session.id}
          checked={draft[session.id]}
          label={`${formatSessionDate(session.date)} · ${attendanceBuoiLabel(session.buoi)}`}
          onLabel={m.retreat_attendance_edit_present()}
          offLabel={m.retreat_attendance_edit_absent()}
          onChange={(event) => {
            const checked = event.currentTarget.checked
            setDraft((current) => ({ ...current, [session.id]: checked }))
          }}
        />
      ))}
      {error ? (
        <Alert color="red" role="alert">
          {error}
        </Alert>
      ) : null}
      <Group justify="flex-end">
        <Button variant="default" onClick={onClose} disabled={saving}>
          {m.retreat_attendance_close()}
        </Button>
        <Button loading={saving} onClick={save}>
          {m.retreat_attendance_edit_save()}
        </Button>
      </Group>
    </Stack>
  )
}
