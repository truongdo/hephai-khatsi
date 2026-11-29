import { Alert, Button, Group, Loader, Select, Stack, Text, TextInput, Title } from '@mantine/core'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ScanLine } from 'lucide-react'
import { useState } from 'react'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import type { AuthClaims } from '#/domain/authClaims'
import { isHePhaiScope } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import type { AttendanceMemberStat, AttendanceSessionSummary } from '#/domain/retreatAttendance'
import { m } from '#/paraglide/messages'
import { orgUnitsQuery } from '#/query/adminQueries'
import { retreatAttendanceKeys } from '#/query/retreatAttendanceKeys'
import { attendanceStatsQuery } from '#/query/retreatAttendanceQueries'
import { setRetreatAttendance } from '#/use-cases/setRetreatAttendance'
import { AttendanceAbsentModal } from './AttendanceAbsentModal'
import { AttendanceEditModal, type AttendanceChange } from './AttendanceEditModal'
import { AttendanceMembersTable } from './AttendanceMembersTable'
import { AttendanceSessionsTable } from './AttendanceSessionsTable'
import { AttendanceStatsStrip } from './AttendanceStatsStrip'
import { filterAttendanceMembers } from './filterAttendanceMembers'

export type RetreatAttendanceBodyProps = {
  retreat: Retreat
  claims: AuthClaims
}

function toOrgOptions(data: { id: string; name: string }[] | undefined) {
  return (data ?? []).map((unit) => ({ value: unit.id, label: unit.name }))
}

/** Body of the retreat detail "Điểm danh" tab: stats per session and per member. */
export function RetreatAttendanceBody({ retreat, claims }: RetreatAttendanceBodyProps) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const hePhai = isHePhaiScope(claims)
  const finalized = retreat.status === 'finalized' || retreat.status === 'finished'
  const readOnly = retreat.status === 'finished'

  const [orgFilter, setOrgFilter] = useState<string | null>(hePhai ? null : claims.orgUnitId)
  const [nameFilter, setNameFilter] = useState('')
  const [absentSession, setAbsentSession] = useState<AttendanceSessionSummary | null>(null)
  const [editMember, setEditMember] = useState<AttendanceMemberStat | null>(null)

  // Giáo đoàn callers are scoped by the Worker; the filter only narrows a hệ phái view.
  const stats = useQuery({
    ...attendanceStatsQuery(retreat.id, orgFilter),
    enabled: finalized,
    placeholderData: keepPreviousData,
  })
  const orgUnits = useQuery({
    ...orgUnitsQuery(),
    enabled: finalized && hePhai && retreat.type === 'he_phai',
    select: toOrgOptions,
  })

  const save = useMutation({
    mutationFn: ({ member, changes }: { member: AttendanceMemberStat; changes: AttendanceChange[] }) =>
      Promise.all(
        changes.map((change) =>
          setRetreatAttendance({
            claims,
            retreatId: retreat.id,
            sessionId: change.sessionId,
            registrationId: member.registrationId,
            present: change.present,
          }),
        ),
      ),
    onSuccess: () => setEditMember(null),
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: retreatAttendanceKeys.stats(retreat.id, orgFilter),
      })
    },
  })

  if (!finalized) {
    return <Alert color="gray">{m.retreat_attendance_not_finalized()}</Alert>
  }
  if (stats.isError) return <QueryErrorAlert error={stats.error} />
  if (!stats.data) return <Loader aria-label="loading" />

  const data = stats.data
  const elapsedSessions = data.sessions.filter((session) => session.elapsed)
  const members = filterAttendanceMembers(data.members, nameFilter)

  return (
    <Stack gap="md">
      <Group justify="flex-end">
        <Button
          leftSection={<ScanLine size={18} />}
          onClick={() =>
            void navigate({ to: '/admin/diem-danh', search: { retreatId: retreat.id } })
          }
        >
          {m.retreat_attendance_open_scan()}
        </Button>
      </Group>
      {readOnly ? <Alert color="gray">{m.retreat_attendance_finished_readonly()}</Alert> : null}

      <AttendanceStatsStrip stats={data} />

      <Title order={5}>{m.retreat_attendance_by_session()}</Title>
      <AttendanceSessionsTable sessions={data.sessions} onShowAbsent={setAbsentSession} />

      <Title order={5}>{m.retreat_attendance_by_member()}</Title>
      <Group align="flex-end" wrap="wrap">
        <TextInput
          aria-label={m.retreat_attendance_filter_member()}
          placeholder={m.retreat_attendance_filter_member()}
          value={nameFilter}
          onChange={(event) => setNameFilter(event.currentTarget.value)}
        />
        {hePhai && retreat.type === 'he_phai' ? (
          <Select
            aria-label={m.retreat_attendance_filter_org()}
            placeholder={m.retreat_attendance_filter_org()}
            clearable
            searchable
            data={orgUnits.data ?? []}
            value={orgFilter}
            onChange={setOrgFilter}
          />
        ) : null}
      </Group>
      {members.length === 0 ? (
        <Text c="dimmed">{m.retreat_attendance_search_empty()}</Text>
      ) : (
        <AttendanceMembersTable
          members={members}
          readOnly={readOnly}
          onEdit={(member) => {
            save.reset()
            setEditMember(member)
          }}
        />
      )}

      <AttendanceAbsentModal
        session={absentSession}
        absent={absentSession ? (data.absentBySession[absentSession.id] ?? []) : []}
        onClose={() => setAbsentSession(null)}
      />
      <AttendanceEditModal
        member={editMember}
        elapsedSessions={elapsedSessions}
        saving={save.isPending}
        error={save.isError ? m.retreat_attendance_error_generic() : null}
        onClose={() => setEditMember(null)}
        onSave={(member, changes) => save.mutate({ member, changes })}
      />
    </Stack>
  )
}
