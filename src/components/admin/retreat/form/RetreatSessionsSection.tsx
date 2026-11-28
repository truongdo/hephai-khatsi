import { Button, Group, Select, Table, TextInput } from '@mantine/core'
import { memo, useMemo } from 'react'
import type { EditableRetreatFieldGroup } from '#/domain/retreatLifecycle'
import type { RetreatSessionBuoi } from '#/domain/retreatSession'
import {
  buildQuickSessions,
  findSessionScheduleIssues,
} from '#/domain/retreatSessionSchedule'
import { m } from '#/paraglide/messages'
import { RetreatFormSection } from './RetreatFormSection'
import {
  sessionIssueMessage,
  type RetreatSessionDraft,
  type SetRetreatFormDraft,
} from './retreatFormDraft'

const BUOI_OPTIONS: { value: RetreatSessionBuoi; label: string }[] = [
  { value: 'sang', label: m.retreat_form_sessions_buoi_sang() },
  { value: 'chieu', label: m.retreat_form_sessions_buoi_chieu() },
  { value: 'toi', label: m.retreat_form_sessions_buoi_toi() },
  { value: 'khac', label: m.retreat_form_sessions_buoi_khac() },
]

function newSessionId(): string {
  return crypto.randomUUID()
}

function sortSessions(sessions: RetreatSessionDraft[]): RetreatSessionDraft[] {
  return [...sessions].sort(
    (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime),
  )
}

/** Adds sáng/chiều/tối for every retreat day, keeping sessions already there (AC4). */
function withQuickSessions(
  existing: RetreatSessionDraft[],
  retreatStart: string,
  retreatEnd: string,
): RetreatSessionDraft[] {
  const taken = new Set(existing.map((session) => `${session.date}|${session.buoi}`))
  const added = buildQuickSessions(retreatStart, retreatEnd)
    .filter((session) => !taken.has(`${session.date}|${session.buoi}`))
    .map((session) => ({ ...session, id: newSessionId() }))
  return sortSessions([...existing, ...added])
}

const SessionRow = memo(function SessionRow({
  session,
  issue,
  disabled,
  setDraft,
}: {
  session: RetreatSessionDraft
  issue: string | undefined
  disabled: boolean
  setDraft: SetRetreatFormDraft
}) {
  const patch = (changes: Partial<RetreatSessionDraft>) =>
    setDraft((current) => ({
      ...current,
      sessions: current.sessions.map((row) =>
        row.id === session.id ? { ...row, ...changes } : row,
      ),
    }))

  return (
    <Table.Tr data-testid="retreat-session-row">
      <Table.Td>
        <TextInput
          aria-label={m.retreat_form_sessions_col_date()}
          type="date"
          value={session.date}
          onChange={(event) => patch({ date: event.currentTarget.value })}
          error={issue}
          disabled={disabled}
        />
      </Table.Td>
      <Table.Td>
        <Select
          aria-label={m.retreat_form_sessions_buoi()}
          data={BUOI_OPTIONS}
          value={session.buoi}
          onChange={(value) => {
            const next = BUOI_OPTIONS.find((option) => option.value === value)
            if (next) patch({ buoi: next.value })
          }}
          allowDeselect={false}
          w={110}
          disabled={disabled}
        />
      </Table.Td>
      <Table.Td>
        <TextInput
          aria-label={m.retreat_form_sessions_col_start()}
          type="time"
          value={session.startTime}
          onChange={(event) => patch({ startTime: event.currentTarget.value })}
          disabled={disabled}
        />
      </Table.Td>
      <Table.Td>
        <TextInput
          aria-label={m.retreat_form_sessions_col_end()}
          type="time"
          value={session.endTime}
          onChange={(event) => patch({ endTime: event.currentTarget.value })}
          disabled={disabled}
        />
      </Table.Td>
      <Table.Td>
        <TextInput
          aria-label={m.retreat_form_sessions_col_noi_dung()}
          value={session.noiDung}
          onChange={(event) => patch({ noiDung: event.currentTarget.value })}
          disabled={disabled}
        />
      </Table.Td>
      <Table.Td>
        <Button
          variant="subtle"
          color="red"
          size="compact-sm"
          onClick={() =>
            setDraft((current) => ({
              ...current,
              sessions: current.sessions.filter((row) => row.id !== session.id),
            }))
          }
          disabled={disabled}
        >
          {m.retreat_form_remove()}
        </Button>
      </Table.Td>
    </Table.Tr>
  )
})

export const RetreatSessionsSection = memo(function RetreatSessionsSection({
  editable,
  todayGmt7,
  sessions,
  thoiGianBatDau,
  thoiGianKetThuc,
  setDraft,
}: {
  editable: EditableRetreatFieldGroup
  /** YYYY-MM-DD; after finalize only sessions from today on can change. */
  todayGmt7: string
  sessions: RetreatSessionDraft[]
  thoiGianBatDau: string
  thoiGianKetThuc: string
  setDraft: SetRetreatFormDraft
}) {
  const sectionDisabled = editable === 'none'
  const hasRange = Boolean(thoiGianBatDau && thoiGianKetThuc)

  // Without a retreat range every row would read as "outside the retreat".
  const issueByIndex = useMemo(() => {
    const map = new Map<number, string>()
    if (!hasRange) return map
    for (const issue of findSessionScheduleIssues(sessions, thoiGianBatDau, thoiGianKetThuc)) {
      if (!map.has(issue.index)) map.set(issue.index, sessionIssueMessage(issue.code))
    }
    return map
  }, [hasRange, sessions, thoiGianBatDau, thoiGianKetThuc])

  return (
    <RetreatFormSection title={m.retreat_form_section_sessions()}>
      {sessions.length > 0 && (
        <Table.ScrollContainer minWidth={760}>
          <Table verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{m.retreat_form_sessions_col_date()}</Table.Th>
                <Table.Th>{m.retreat_form_sessions_buoi()}</Table.Th>
                <Table.Th>{m.retreat_form_sessions_col_start()}</Table.Th>
                <Table.Th>{m.retreat_form_sessions_col_end()}</Table.Th>
                <Table.Th>{m.retreat_form_sessions_col_noi_dung()}</Table.Th>
                <Table.Th w={80} />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {sessions.map((session, index) => (
                <SessionRow
                  key={session.id}
                  session={session}
                  issue={issueByIndex.get(index)}
                  disabled={
                    sectionDisabled ||
                    (editable === 'finalizedSubset' && session.date < todayGmt7)
                  }
                  setDraft={setDraft}
                />
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      <Group>
        <Button
          variant="light"
          onClick={() =>
            setDraft((current) => ({
              ...current,
              sessions: [
                ...current.sessions,
                {
                  id: newSessionId(),
                  date: '',
                  buoi: 'sang',
                  startTime: '07:00',
                  endTime: '11:00',
                  noiDung: '',
                },
              ],
            }))
          }
          disabled={sectionDisabled}
        >
          {m.retreat_form_sessions_add()}
        </Button>
        <Button
          variant="default"
          onClick={() =>
            setDraft((current) => ({
              ...current,
              sessions: withQuickSessions(
                current.sessions,
                current.thoiGianBatDau,
                current.thoiGianKetThuc,
              ),
            }))
          }
          disabled={sectionDisabled || !hasRange}
        >
          {m.retreat_form_sessions_quick()}
        </Button>
      </Group>
    </RetreatFormSection>
  )
})
