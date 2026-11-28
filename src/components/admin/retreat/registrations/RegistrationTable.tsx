import { Checkbox, Table } from '@mantine/core'
import { AdminDataTable } from '#/components/admin/AdminDataTable'
import { AdminSortableTh } from '#/components/admin/AdminSortableTh'
import type { useAdminListSelection } from '#/components/admin/useAdminListSelection'
import type { RetreatExtraField, RetreatStatus } from '#/domain/retreat'
import { m } from '#/paraglide/messages'
import type {
  RegistrationListItem,
  RegistrationListSort,
} from '#/repositories/retreatRegistrationRepo'
import type { RegistrationFilterState, RegistrationSortBy } from './registrationFilters'
import { RegistrationRow, type RegistrationRowProps } from './RegistrationRow'

type RowHandlers = Pick<
  RegistrationRowProps,
  'onToggle' | 'onApprove' | 'onReject' | 'onReset' | 'onCancel' | 'onRoomCommit'
>

export type RegistrationTableProps = RowHandlers & {
  items: RegistrationListItem[]
  extraFields: RetreatExtraField[]
  showOrgUnit: boolean
  /** Retreat status when the Phòng column is shown (R31), null when it is not. */
  roomRetreatStatus: RetreatStatus | null
  /** First load: skeleton rows. */
  loading: boolean
  /** A filter or sort change is loading; the previous rows stay, dimmed. */
  refreshing: boolean
  sort: Pick<RegistrationFilterState, 'sortBy' | 'sortDir'>
  onSort: (column: RegistrationListSort) => void
  selection: ReturnType<typeof useAdminListSelection>
  busyIds: ReadonlySet<string>
}

function SortTh({
  column,
  label,
  sort,
  onSort,
}: {
  column: RegistrationListSort
  label: string
  sort: RegistrationTableProps['sort']
  onSort: RegistrationTableProps['onSort']
}) {
  return (
    <AdminSortableTh<RegistrationSortBy>
      column={column}
      label={label}
      sortBy={sort.sortBy}
      sortDir={sort.sortDir}
      onSort={() => onSort(column)}
    />
  )
}

export function RegistrationTable({
  items,
  extraFields,
  showOrgUnit,
  roomRetreatStatus,
  loading,
  refreshing,
  sort,
  onSort,
  selection,
  busyIds,
  ...handlers
}: RegistrationTableProps) {
  return (
    <div aria-busy={refreshing} style={{ opacity: refreshing ? 0.6 : 1 }}>
      <AdminDataTable
        loading={loading}
        empty={!loading && items.length === 0}
        aria-label={m.admin_retreat_registrations_table_aria()}
      >
        <Table.Thead>
          <Table.Tr>
            <Table.Th w={40}>
              <Checkbox
                checked={selection.allLoadedSelected}
                indeterminate={selection.someSelected}
                onChange={selection.toggleAllLoaded}
                aria-label={m.retreat_review_select_all_aria()}
              />
            </Table.Th>
            <Table.Th>{m.retreat_review_col_index()}</Table.Th>
            <SortTh column="phapDanh" label={m.admin_retreat_registrations_col_member()} sort={sort} onSort={onSort} />
            {showOrgUnit && (
              <SortTh column="orgUnit" label={m.retreat_review_col_org_unit()} sort={sort} onSort={onSort} />
            )}
            <SortTh column="giaoPham" label={m.retreat_review_col_rank()} sort={sort} onSort={onSort} />
            <SortTh
              column="thoGioiTyKheo"
              label={m.retreat_review_col_ty_kheo_year()}
              sort={sort}
              onSort={onSort}
            />
            <SortTh column="haLap" label={m.retreat_review_col_ha_lap()} sort={sort} onSort={onSort} />
            <Table.Th>{m.retreat_review_col_answers()}</Table.Th>
            <Table.Th>{m.admin_retreat_registrations_col_registered_via()}</Table.Th>
            {roomRetreatStatus && <Table.Th>{m.retreat_orglist_col_room()}</Table.Th>}
            <SortTh column="status" label={m.admin_retreat_registrations_col_status()} sort={sort} onSort={onSort} />
            <Table.Th>{m.admin_retreat_registrations_col_actions()}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {items.map((item, index) => (
            <RegistrationRow
              key={item.registration.id}
              item={item}
              index={index}
              extraFields={extraFields}
              showOrgUnit={showOrgUnit}
              roomRetreatStatus={roomRetreatStatus}
              selected={selection.selectedIds.has(item.registration.id)}
              busy={busyIds.has(item.registration.id)}
              {...handlers}
            />
          ))}
        </Table.Tbody>
      </AdminDataTable>
    </div>
  )
}
