import { Table, Text } from '@mantine/core'
import { memo } from 'react'
import { AdminDataTable } from '#/components/admin/AdminDataTable'
import { emptyCell } from '#/components/admin/emptyCell'
import { rankLabel } from '#/components/filler/fillerFormOptions'
import { TextLink } from '#/components/routing/MantineRouterLinks'
import type { Retreat } from '#/domain/retreat'
import { canSetRoom } from '#/domain/retreatOrgListAccess'
import { m } from '#/paraglide/messages'
import type { AcceptedAttendee } from '#/repositories/retreatOrgListRepo'
import { memberTitle } from '../registrations/registrationLabels'
import { RoomInput, type RoomInputProps } from '../orgList/RoomInput'

type AttendeeRowProps = {
  attendee: AcceptedAttendee
  /** 0-based position in the loaded list. */
  index: number
  retreatStatus: Retreat['status']
  onRoomCommit: RoomInputProps['onCommit']
}

const AttendeeRow = memo(function AttendeeRow({
  attendee,
  index,
  retreatStatus,
  onRoomCommit,
}: AttendeeRowProps) {
  const { registration, member, orgUnit } = attendee
  const name = memberTitle(member)

  return (
    <Table.Tr>
      <Table.Td>{index + 1}</Table.Td>
      <Table.Td>
        <TextLink to="/admin/members/$id" params={{ id: member.id }} size="sm" c="teal.7" fw={600}>
          {name}
        </TextLink>
        {member.phapDanh && member.theDanh && (
          <Text size="xs" c="dimmed">
            {member.theDanh}
          </Text>
        )}
      </Table.Td>
      <Table.Td>{orgUnit.name}</Table.Td>
      <Table.Td>{emptyCell(rankLabel(member.giaoPhamHePhaiRank ?? undefined, member.sanghaType))}</Table.Td>
      <Table.Td>{emptyCell(member.thoGioiTyKheoYear?.toString())}</Table.Td>
      <Table.Td>{emptyCell(member.haLap?.toString())}</Table.Td>
      <Table.Td>
        <RoomInput
          id={registration.id}
          name={name}
          value={registration.room}
          readOnly={!canSetRoom(retreatStatus, registration)}
          onCommit={onRoomCommit}
        />
      </Table.Td>
    </Table.Tr>
  )
})

export type AcceptedAttendeesTableProps = Omit<AttendeeRowProps, 'attendee' | 'index'> & {
  attendees: AcceptedAttendee[]
  loading: boolean
}

/** The combined list of accepted Giáo đoàn, in the Worker's order, with the room typed in place. */
export function AcceptedAttendeesTable({ attendees, loading, ...row }: AcceptedAttendeesTableProps) {
  return (
    <AdminDataTable
      loading={loading}
      empty={!loading && attendees.length === 0}
      emptyMessage={m.retreat_orglist_accepted_empty()}
      aria-label={m.retreat_orglist_accepted_table_aria()}
    >
      <Table.Thead>
        <Table.Tr>
          <Table.Th>{m.retreat_review_col_index()}</Table.Th>
          <Table.Th>{m.admin_retreat_registrations_col_member()}</Table.Th>
          <Table.Th>{m.retreat_review_col_org_unit()}</Table.Th>
          <Table.Th>{m.retreat_review_col_rank()}</Table.Th>
          <Table.Th>{m.retreat_review_col_ty_kheo_year()}</Table.Th>
          <Table.Th>{m.retreat_review_col_ha_lap()}</Table.Th>
          <Table.Th>{m.retreat_orglist_col_room()}</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {attendees.map((attendee, index) => (
          <AttendeeRow key={attendee.registration.id} attendee={attendee} index={index} {...row} />
        ))}
      </Table.Tbody>
    </AdminDataTable>
  )
}
