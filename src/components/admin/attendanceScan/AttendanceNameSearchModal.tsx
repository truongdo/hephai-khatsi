import { Alert, Badge, Button, Group, Loader, Modal, Stack, Text, TextInput } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { attendanceMemberLabel } from '#/components/admin/retreat/attendanceLabels'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import type { AttendanceScanResult, AttendanceSearchHit } from '#/domain/retreatAttendance'
import { m } from '#/paraglide/messages'
import { attendanceSearchQuery } from '#/query/retreatAttendanceQueries'
import { markRetreatAttendanceByName } from '#/use-cases/markRetreatAttendanceByName'
import { attendanceErrorKind, attendanceErrorMessage } from './attendanceScanError'
import { SCAN_INPUT_STYLES } from './attendanceScanInputStyles'

const SEARCH_DEBOUNCE_MS = 300

type AttendanceNameSearchModalProps = {
  opened: boolean
  onClose: () => void
  retreatId: string
  sessionId: string
  onMarked: (result: AttendanceScanResult) => void
}

/** Fallback for attendees who forgot their card (AC33, AC36). */
export function AttendanceNameSearchModal({
  opened,
  onClose,
  retreatId,
  sessionId,
  onMarked,
}: AttendanceNameSearchModalProps) {
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const [debounced] = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS)
  const searchOptions = attendanceSearchQuery(retreatId, sessionId, debounced)

  const search = useQuery({
    ...searchOptions,
    enabled: opened && debounced.length > 0,
    placeholderData: (previous) => previous,
  })

  const mark = useMutation({
    mutationFn: (registrationId: string) =>
      markRetreatAttendanceByName({ retreatId, sessionId, registrationId }),
    onSuccess: (result, registrationId) => {
      queryClient.setQueryData(searchOptions.queryKey, (data) =>
        data && {
          items: data.items.map((hit) =>
            hit.registrationId === registrationId
              ? { ...hit, present: true, recordedAt: result.recordedAt ?? result.alreadyAt }
              : hit,
          ),
        },
      )
      onMarked(result)
    },
  })

  const hits = debounced.length > 0 ? search.data?.items : undefined

  return (
    <Modal opened={opened} onClose={onClose} title={m.retreat_attendance_search_title()} fullScreen>
      <Stack gap="md">
        <TextInput
          data-autofocus
          autoComplete="off"
          placeholder={m.retreat_attendance_search_placeholder()}
          aria-label={m.retreat_attendance_search_placeholder()}
          value={text}
          onChange={(event) => setText(event.currentTarget.value)}
          rightSection={search.isFetching ? <Loader size="xs" /> : null}
          styles={SCAN_INPUT_STYLES}
        />
        {mark.isError ? (
          <Alert color="red" role="alert">
            {attendanceErrorMessage(attendanceErrorKind(mark.error))}
          </Alert>
        ) : null}
        {search.isError ? <QueryErrorAlert error={search.error} /> : null}
        {hits?.length === 0 ? <Text c="dimmed">{m.retreat_attendance_search_empty()}</Text> : null}
        {hits?.map((hit) => (
          <SearchHitRow
            key={hit.registrationId}
            hit={hit}
            marking={mark.isPending && mark.variables === hit.registrationId}
            disabled={mark.isPending}
            onMark={() => mark.mutate(hit.registrationId)}
          />
        ))}
        <Button variant="default" onClick={onClose}>
          {m.retreat_attendance_close()}
        </Button>
      </Stack>
    </Modal>
  )
}

function SearchHitRow({
  hit,
  marking,
  disabled,
  onMark,
}: {
  hit: AttendanceSearchHit
  marking: boolean
  disabled: boolean
  onMark: () => void
}) {
  return (
    <Group justify="space-between" wrap="nowrap">
      <Stack gap={0}>
        <Text fw={600}>{attendanceMemberLabel(hit)}</Text>
        <Text size="sm" c="dimmed">
          {hit.orgUnitName}
        </Text>
      </Stack>
      {hit.present ? (
        <Badge color="green" variant="light">
          {m.retreat_attendance_already_present()}
        </Badge>
      ) : (
        <Button loading={marking} disabled={disabled} onClick={onMark}>
          {m.retreat_attendance_mark_present()}
        </Button>
      )}
    </Group>
  )
}
