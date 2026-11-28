import { Badge, Button, Group, Table } from '@mantine/core'
import { memo } from 'react'
import { AdminDataTable } from '#/components/admin/AdminDataTable'
import { emptyCell } from '#/components/admin/emptyCell'
import { ButtonLink } from '#/components/routing/MantineRouterLinks'
import type { Retreat } from '#/domain/retreat'
import { effectiveOrgListStatus } from '#/domain/retreatOrgList'
import { canAcceptOrgList, canReturnOrgList } from '#/domain/retreatOrgListAccess'
import { m } from '#/paraglide/messages'
import type { OrgListSummaryItem } from '#/repositories/retreatOrgListRepo'
import { formatGmt7DateTime } from '../retreatLabels'
import { ORG_LIST_STATUS_COLOR, orgListStatusLabel } from '../orgList/orgListLabels'

type RetreatState = Pick<Retreat, 'id' | 'type' | 'status'>

type OrgListSummaryRowProps = {
  retreat: RetreatState
  item: OrgListSummaryItem
  /** A write on this org unit's list is in flight. */
  busy: boolean
  onAccept: (orgUnitId: string) => void
  onReturn: (orgUnit: { id: string; name: string }) => void
}

const OrgListSummaryRow = memo(function OrgListSummaryRow({
  retreat,
  item,
  busy,
  onAccept,
  onReturn,
}: OrgListSummaryRowProps) {
  const { orgUnit, list } = item
  const status = effectiveOrgListStatus(list?.status)

  return (
    <Table.Tr>
      <Table.Td>{orgUnit.name}</Table.Td>
      <Table.Td>{item.registrationCount}</Table.Td>
      <Table.Td>{item.approvedCount}</Table.Td>
      <Table.Td>
        <Badge color={ORG_LIST_STATUS_COLOR[status]} variant="light" radius="sm">
          {orgListStatusLabel(status)}
        </Badge>
      </Table.Td>
      <Table.Td>{emptyCell(list?.sentAt ? formatGmt7DateTime(list.sentAt) : null)}</Table.Td>
      <Table.Td>
        <Group gap="xs" wrap="nowrap">
          {canAcceptOrgList(retreat, status) && (
            <Button size="compact-xs" variant="light" loading={busy} onClick={() => onAccept(orgUnit.id)}>
              {m.retreat_orglist_accept()}
            </Button>
          )}
          {canReturnOrgList(retreat, status) && (
            <Button
              size="compact-xs"
              color="red"
              variant="light"
              disabled={busy}
              onClick={() => onReturn({ id: orgUnit.id, name: orgUnit.name })}
            >
              {m.retreat_orglist_return()}
            </Button>
          )}
          <ButtonLink
            to="/admin/retreats/$id/registrations"
            params={{ id: retreat.id }}
            search={{ orgUnitId: orgUnit.id }}
            size="compact-xs"
            variant="default"
          >
            {m.retreat_orglist_view()}
          </ButtonLink>
        </Group>
      </Table.Td>
    </Table.Tr>
  )
})

export type OrgListSummaryTableProps = Omit<OrgListSummaryRowProps, 'item' | 'busy'> & {
  items: OrgListSummaryItem[]
  loading: boolean
  /** Org unit whose list action is in flight. */
  busyOrgUnitId: string | null
}

/** The Giáo đoàn rows of Tổng hợp: counts, list status and the hệ phái decision buttons. */
export function OrgListSummaryTable({ items, loading, busyOrgUnitId, ...row }: OrgListSummaryTableProps) {
  return (
    <AdminDataTable
      loading={loading}
      empty={!loading && items.length === 0}
      aria-label={m.retreat_orglist_org_table_aria()}
    >
      <Table.Thead>
        <Table.Tr>
          <Table.Th>{m.retreat_review_col_org_unit()}</Table.Th>
          <Table.Th>{m.retreat_orglist_col_registered()}</Table.Th>
          <Table.Th>{m.retreat_orglist_col_approved()}</Table.Th>
          <Table.Th>{m.retreat_orglist_col_status()}</Table.Th>
          <Table.Th>{m.retreat_orglist_col_sent_at()}</Table.Th>
          <Table.Th>{m.retreat_orglist_col_actions()}</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {items.map((item) => (
          <OrgListSummaryRow
            key={item.orgUnit.id}
            item={item}
            busy={busyOrgUnitId === item.orgUnit.id}
            {...row}
          />
        ))}
      </Table.Tbody>
    </AdminDataTable>
  )
}