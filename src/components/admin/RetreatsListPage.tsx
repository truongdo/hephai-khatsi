import {
  Badge,
  Button,
  Checkbox,
  Group,
  Select,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core'
import { Link } from '@tanstack/react-router'
import { TextLink } from '#/components/routing/MantineRouterLinks'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { m } from '#/paraglide/messages'
import { useAdminClaim } from '#/auth/useAdminClaim'
import { AdminDenied } from '#/components/admin/AdminDenied'
import { AdminConfirmDeleteModal } from '#/components/admin/AdminConfirmDeleteModal'
import { AdminDataTable } from '#/components/admin/AdminDataTable'
import { AdminLoadMoreSentinel } from '#/components/admin/AdminLoadMoreSentinel'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import { canManageRetreats, isHePhaiScope } from '#/domain/authClaims'
import { isoToGmt7Date } from '#/domain/gmt7Date'
import type { RetreatLoai, RetreatStatus, RetreatType } from '#/domain/retreat'
import { retreatDisplayStatus } from '#/domain/retreatLifecycle'
import { adminKeys } from '#/query/adminKeys'
import { orgUnitsQuery, retreatsQuery } from '#/query/adminQueries'
import type {
  ListRetreatsAdminInput,
  RetreatAdminListItem,
} from '#/repositories/adminListTypes'
import { useAdminListSelection } from '#/components/admin/useAdminListSelection'
import { deleteRetreats } from '#/use-cases/deleteRetreats'
import { RetreatStatusBadge } from './retreat/RetreatStatusBadge'
import {
  formatDateRange,
  retreatLoaiLabel,
  retreatLoaiOptions,
  retreatStatusLabel,
  retreatTypeLabel,
  retreatTypeOptions,
} from './retreat/retreatLabels'

const STATUS_OPTIONS: { value: RetreatStatus; label: string }[] = (
  ['draft', 'open', 'closed', 'finalized', 'finished'] as const
).map((status) => ({ value: status, label: retreatStatusLabel(status) }))

const LOAI_OPTIONS = retreatLoaiOptions()
const TYPE_OPTIONS = retreatTypeOptions()

function buildListFilters(input: {
  giaoDoanOrgUnitId: string | null | undefined
  orgUnitFilter: string | null
  typeFilter: RetreatType | null
  loaiFilter: RetreatLoai | null
  statusFilter: RetreatStatus | null
}): ListRetreatsAdminInput {
  // A giáo đoàn admin lists their own org unit (the Worker adds every hệ phái
  // retreat to it); asking for hệ phái only takes no org unit.
  const orgUnitId =
    input.typeFilter === 'he_phai'
      ? undefined
      : (input.giaoDoanOrgUnitId ?? input.orgUnitFilter ?? undefined)
  return {
    orgUnitId,
    type: input.typeFilter ?? undefined,
    loai: input.loaiFilter ?? undefined,
    status: input.statusFilter ?? undefined,
  }
}

export function RetreatsListPage() {
  const claim = useAdminClaim()
  const queryClient = useQueryClient()

  const manageRetreats =
    claim.status === 'admin' &&
    canManageRetreats({ role: claim.role, orgUnitId: claim.orgUnitId })

  const isHePhaiScoped =
    claim.status === 'admin' &&
    isHePhaiScope({ role: claim.role, orgUnitId: claim.orgUnitId })

  const [orgUnitFilter, setOrgUnitFilter] = useState<string | null>(null)
  const [typeFilter, setTypeFilter] = useState<RetreatType | null>(null)
  const [loaiFilter, setLoaiFilter] = useState<RetreatLoai | null>(null)
  const [statusFilter, setStatusFilter] = useState<RetreatStatus | null>(null)
  const [cursor, setCursor] = useState<string | undefined>(undefined)
  const [allItems, setAllItems] = useState<RetreatAdminListItem[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const lastAppendedKeyRef = useRef<string | null>(null)
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(null)

  const claims =
    claim.status === 'admin'
      ? { role: claim.role, orgUnitId: claim.orgUnitId }
      : null

  const filters = buildListFilters({
    giaoDoanOrgUnitId:
      claim.status === 'admin' && claim.role === 'giao_doan_admin'
        ? (claim.orgUnitId ?? undefined)
        : undefined,
    orgUnitFilter,
    typeFilter,
    loaiFilter,
    statusFilter,
  })

  const filterKey = [
    filters.orgUnitId,
    filters.type,
    filters.loai,
    filters.status,
  ].join(':')

  useEffect(() => {
    setCursor(undefined)
    setAllItems([])
    setNextCursor(null)
    lastAppendedKeyRef.current = null
  }, [filterKey])

  const orgUnits = useQuery({
    ...orgUnitsQuery(),
    enabled: manageRetreats,
  })

  const retreats = useQuery({
    ...retreatsQuery({ ...filters, cursor }),
    enabled: manageRetreats,
    staleTime: 5 * 60_000,
  })

  useEffect(() => {
    if (!retreats.data) return
    const appendKey = `${cursor ?? 'start'}:${retreats.dataUpdatedAt}`
    if (lastAppendedKeyRef.current === appendKey) return
    lastAppendedKeyRef.current = appendKey
    if (cursor) {
      setAllItems((prev) => [...prev, ...retreats.data.items])
    } else {
      setAllItems(retreats.data.items)
    }
    setNextCursor(retreats.data.nextCursor)
  }, [retreats.data, retreats.dataUpdatedAt, cursor])

  const orgUnitNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const unit of orgUnits.data ?? []) {
      map.set(unit.id, unit.name)
    }
    return map
  }, [orgUnits.data])

  const orgUnitSelectData = useMemo(
    () =>
      (orgUnits.data ?? []).map((unit) => ({
        value: unit.id,
        label: unit.name,
      })),
    [orgUnits.data],
  )

  const isLoading = retreats.isPending && allItems.length === 0
  const todayGmt7 = isoToGmt7Date(new Date().toISOString())

  const deletableIds = allItems
    .filter((retreat) => retreat.status === 'draft')
    .map((retreat) => retreat.id)
  const selection = useAdminListSelection(deletableIds)

  const deleteMutation = useMutation({
    mutationFn: async (retreatIds: string[]) => {
      if (!claims) throw new Error('Not signed in as admin')
      await deleteRetreats(claims, retreatIds)
    },
    onSuccess: async () => {
      setPendingDeleteIds(null)
      selection.clear()
      setCursor(undefined)
      setAllItems([])
      setNextCursor(null)
      lastAppendedKeyRef.current = null
      await queryClient.invalidateQueries({
        queryKey: [...adminKeys.all, 'retreats'],
      })
    },
    onError: () => {
      setPendingDeleteIds(null)
      void queryClient.invalidateQueries({
        queryKey: [...adminKeys.all, 'retreats'],
      })
    },
  })

  if (claim.status === 'admin' && !manageRetreats) {
    return <AdminDenied />
  }

  return (
    <Stack>
      <Group justify="space-between" align="center" wrap="wrap" gap="sm">
        <Title order={2}>{m.admin_nav_retreats()}</Title>
        <Button component={Link} to="/admin/retreats/new">
          {m.admin_retreats_create()}
        </Button>
      </Group>

      <Group wrap="wrap" gap="sm" align="flex-end">
        <Select
          label={m.retreat_form_type_label()}
          placeholder={m.admin_filter_all()}
          data={TYPE_OPTIONS}
          value={typeFilter}
          onChange={(value) => setTypeFilter(value as RetreatType | null)}
          clearable
          w={{ base: '100%', sm: 180 }}
        />
        {isHePhaiScoped && (
          <Select
            label={m.admin_retreats_filter_org_unit()}
            placeholder={m.admin_filter_all()}
            data={orgUnitSelectData}
            value={orgUnitFilter}
            onChange={setOrgUnitFilter}
            clearable
            searchable
            disabled={typeFilter === 'he_phai'}
            w={{ base: '100%', sm: 220 }}
          />
        )}
        <Select
          label={m.retreat_form_loai_label()}
          placeholder={m.admin_filter_all()}
          data={LOAI_OPTIONS}
          value={loaiFilter}
          onChange={(value) => setLoaiFilter(value as RetreatLoai | null)}
          clearable
          w={{ base: '100%', sm: 220 }}
        />
        <Select
          label={m.admin_retreats_filter_status()}
          placeholder={m.admin_filter_all()}
          data={STATUS_OPTIONS}
          value={statusFilter}
          onChange={(value) => setStatusFilter(value as RetreatStatus | null)}
          clearable
          w={{ base: '100%', sm: 200 }}
        />
      </Group>

      {selection.selectedCount > 0 && (
        <Group wrap="wrap">
          <Text>{m.admin_bulk_selected({ count: selection.selectedCount })}</Text>
          <Button
            color="red"
            onClick={() => setPendingDeleteIds([...selection.selectedIds])}
          >
            {m.admin_bulk_delete()}
          </Button>
        </Group>
      )}

      {deleteMutation.error && (
        <Text c="red" size="sm" role="alert">
          {deleteMutation.error.message}
        </Text>
      )}

      {retreats.isError && retreats.error && (
        <QueryErrorAlert error={retreats.error} />
      )}
      {!retreats.isError && (
        <>
          <AdminDataTable
            loading={isLoading}
            empty={!isLoading && allItems.length === 0}
            aria-label={m.admin_nav_retreats()}
          >
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={40}>
                  <Checkbox
                    checked={selection.allLoadedSelected}
                    indeterminate={selection.someSelected}
                    disabled={deletableIds.length === 0}
                    onChange={selection.toggleAllLoaded}
                    aria-label={m.admin_bulk_selected({
                      count: selection.selectedCount,
                    })}
                  />
                </Table.Th>
                <Table.Th>{m.admin_retreats_col_name()}</Table.Th>
                <Table.Th>{m.retreat_form_col_level_loai()}</Table.Th>
                <Table.Th>{m.admin_retreats_col_course_dates()}</Table.Th>
                <Table.Th>{m.admin_retreats_col_registration_window()}</Table.Th>
                <Table.Th>{m.retreat_form_col_registration_count()}</Table.Th>
                <Table.Th>{m.admin_retreats_col_status()}</Table.Th>
                <Table.Th w={80} />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {allItems.map((retreat) => (
                <Table.Tr key={retreat.id}>
                  <Table.Td>
                    {retreat.status === 'draft' && (
                      <Checkbox
                        checked={selection.selectedIds.has(retreat.id)}
                        onChange={() => selection.toggle(retreat.id)}
                        aria-label={retreat.name}
                      />
                    )}
                  </Table.Td>
                  <Table.Td>
                    <TextLink
                      to="/admin/retreats/$id/registrations"
                      params={{ id: retreat.id }}
                      c="teal.7"
                      fw={600}
                    >
                      {retreat.name}
                    </TextLink>
                    <Text size="sm" c="dimmed">
                      {retreat.diaDiem}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge variant="light" radius="sm">
                      {retreat.orgUnitId
                        ? (orgUnitNameById.get(retreat.orgUnitId) ??
                          retreatTypeLabel(retreat.type))
                        : retreatTypeLabel(retreat.type)}
                    </Badge>
                    <Text size="sm" c="dimmed">
                      {retreatLoaiLabel(retreat.loai)}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    {formatDateRange(
                      retreat.thoiGianBatDau,
                      retreat.thoiGianKetThuc,
                    )}
                  </Table.Td>
                  <Table.Td>
                    {formatDateRange(retreat.dangKyMoTu, retreat.dangKyDongLuc)}
                  </Table.Td>
                  <Table.Td>
                    {retreat.registrationCount}
                    {retreat.myOrgRegistrationCount !== undefined && (
                      <Text span size="sm" c="dimmed" ml={4}>
                        {m.retreat_form_list_my_org_count({
                          count: retreat.myOrgRegistrationCount,
                        })}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <RetreatStatusBadge
                      status={retreatDisplayStatus(retreat, todayGmt7)}
                    />
                  </Table.Td>
                  <Table.Td>
                    {retreat.status === 'draft' && (
                      <Button
                        variant="subtle"
                        color="red"
                        size="compact-sm"
                        aria-label={`${m.admin_retreats_delete()} ${retreat.name}`}
                        onClick={() => setPendingDeleteIds([retreat.id])}
                      >
                        {m.admin_retreats_delete()}
                      </Button>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </AdminDataTable>
          <AdminLoadMoreSentinel
            hasMore={!!nextCursor}
            isFetching={retreats.isFetching}
            onLoadMore={() => {
              if (nextCursor) setCursor(nextCursor)
            }}
          />
        </>
      )}

      <AdminConfirmDeleteModal
        opened={pendingDeleteIds !== null}
        count={pendingDeleteIds?.length ?? 0}
        loading={deleteMutation.isPending}
        onCancel={() => setPendingDeleteIds(null)}
        onConfirm={() => {
          if (pendingDeleteIds) deleteMutation.mutate(pendingDeleteIds)
        }}
      />
    </Stack>
  )
}
