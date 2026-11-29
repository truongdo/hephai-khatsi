import { Loader, Stack, Table, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import type { MemberRetreatHistory as MemberRetreatHistoryItem } from '#/domain/memberRetreatHistory'
import { m } from '#/paraglide/messages'
import { memberRetreatHistoryQuery } from '#/query/retreatFinishQueries'
import { QueryErrorAlert } from './QueryErrorAlert'
import { formatAttendanceRate, formatSessionDate } from './retreat/attendanceLabels'
import { retreatTypeLabel } from './retreat/retreatLabels'

function formatPeriod({ startDate, endDate }: Pick<MemberRetreatHistoryItem, 'startDate' | 'endDate'>) {
  if (!startDate) return ''
  const start = formatSessionDate(startDate)
  return endDate && endDate !== startDate ? `${start} – ${formatSessionDate(endDate)}` : start
}

/** Read-only retreats the system recorded on finish (R46); separate from the hand-entered khóa tu. */
export function MemberRetreatHistory({ memberId }: { memberId: string }) {
  const history = useQuery(memberRetreatHistoryQuery(memberId))

  return (
    <Stack gap="xs">
      <Title order={5}>{m.retreat_finish_history_title()}</Title>
      {history.isError ? <QueryErrorAlert error={history.error} /> : null}
      {history.isPending ? <Loader size="sm" aria-label="loading" /> : null}
      {history.data && history.data.items.length === 0 ? (
        <Text c="dimmed" size="sm">
          {m.retreat_finish_history_empty()}
        </Text>
      ) : null}
      {history.data && history.data.items.length > 0 ? (
        <Table.ScrollContainer minWidth={480}>
          <Table striped withTableBorder>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{m.retreat_finish_history_col_retreat()}</Table.Th>
                <Table.Th>{m.retreat_finish_history_col_type()}</Table.Th>
                <Table.Th>{m.retreat_finish_history_col_time()}</Table.Th>
                <Table.Th>{m.retreat_finish_history_col_rate()}</Table.Th>
                <Table.Th>{m.retreat_finish_history_col_certificate()}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {history.data.items.map((item) => (
                <Table.Tr key={item.id}>
                  <Table.Td>{item.name}</Table.Td>
                  <Table.Td>{retreatTypeLabel(item.type)}</Table.Td>
                  <Table.Td>{formatPeriod(item)}</Table.Td>
                  <Table.Td>{formatAttendanceRate(item.rate) || '–'}</Table.Td>
                  <Table.Td>{item.certificateNumber ?? '–'}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : null}
    </Stack>
  )
}
