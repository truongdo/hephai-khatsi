import { Table } from '@mantine/core'
import type { RetreatReportOrgRow } from '#/domain/retreatReport'
import { m } from '#/paraglide/messages'
import { formatAttendanceRate } from '../attendanceLabels'

export function FinishOrgsTable({ orgs }: { orgs: readonly RetreatReportOrgRow[] }) {
  return (
    <Table.ScrollContainer minWidth={640}>
      <Table striped highlightOnHover withTableBorder>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{m.retreat_finish_col_org()}</Table.Th>
            <Table.Th>{m.retreat_finish_col_registered()}</Table.Th>
            <Table.Th>{m.retreat_finish_col_approved()}</Table.Th>
            <Table.Th>{m.retreat_finish_col_official()}</Table.Th>
            <Table.Th>{m.retreat_finish_col_present()}</Table.Th>
            <Table.Th>{m.retreat_finish_col_passed()}</Table.Th>
            <Table.Th>{m.retreat_finish_col_certs()}</Table.Th>
            <Table.Th>{m.retreat_finish_col_rate()}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {orgs.map((org) => (
            <Table.Tr key={org.orgUnitId}>
              <Table.Td>{org.orgUnitName}</Table.Td>
              <Table.Td>{org.registeredCount}</Table.Td>
              <Table.Td>{org.approvedCount}</Table.Td>
              <Table.Td>{org.officialCount}</Table.Td>
              <Table.Td>{org.presentCount}</Table.Td>
              <Table.Td>{org.passedCount}</Table.Td>
              <Table.Td>{org.certificateCount}</Table.Td>
              <Table.Td>{formatAttendanceRate(org.averageRate) || '–'}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  )
}
