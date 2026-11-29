import { Alert, Button, Group, Loader, Stack } from '@mantine/core'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { useAdminClaim } from '#/auth/useAdminClaim'
import { AdminDenied } from '#/components/admin/AdminDenied'
import { AdminLoadMoreSentinel } from '#/components/admin/AdminLoadMoreSentinel'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import { useAdminListSelection } from '#/components/admin/useAdminListSelection'
import { GiaoDoanFinalizeBar } from '#/components/admin/retreat/orgList/GiaoDoanFinalizeBar'
import { RetreatExportMenu } from '#/components/admin/retreat/exports/RetreatExportMenu'
import { RetreatImportRoomsButton } from '#/components/admin/retreat/exports/RetreatImportRoomsButton'
import { OrgListStatusStrip } from '#/components/admin/retreat/orgList/OrgListStatusStrip'
import { orgListErrorMessage } from '#/components/admin/retreat/orgList/orgListLabels'
import { useOrgListMutations } from '#/components/admin/retreat/orgList/useOrgListMutations'
import { CancelRegistrationModal } from '#/components/admin/retreat/registrations/CancelRegistrationModal'
import { ProxyRegistrationModal } from '#/components/admin/retreat/registrations/ProxyRegistrationModal'
import { RegistrationBulkBar } from '#/components/admin/retreat/registrations/RegistrationBulkBar'
import { RegistrationFilters } from '#/components/admin/retreat/registrations/RegistrationFilters.tsx'
import {
  INITIAL_REGISTRATION_FILTERS,
  nextSort,
  toListFilters,
  type RegistrationFilterState,
} from '#/components/admin/retreat/registrations/registrationFilters'
import { registrationErrorMessage } from '#/components/admin/retreat/registrations/registrationErrors'
import { RegistrationStatsStrip } from '#/components/admin/retreat/registrations/RegistrationStatsStrip'
import { RegistrationTable } from '#/components/admin/retreat/registrations/RegistrationTable'
import { RejectRegistrationsModal } from '#/components/admin/retreat/registrations/RejectRegistrationsModal'
import {
  useRegistrationMutations,
  type ReviewVariables,
} from '#/components/admin/retreat/registrations/useRegistrationMutations'
import { canManageRetreats, isHePhaiScope, type AuthClaims } from '#/domain/authClaims'
import type { Retreat, RetreatStatus } from '#/domain/retreat'
import type { OrgUnit } from '#/domain/types'
import { m } from '#/paraglide/messages'
import { orgUnitsQuery, retreatQuery } from '#/query/adminQueries'
import { retreatRegistrationsQuery } from '#/query/retreatRegistrationQueries'
import type { RegistrationListSort } from '#/repositories/retreatRegistrationRepo'

const NO_IDS: ReadonlySet<string> = new Set()
const ROOM_RETREAT_STATUSES: readonly RetreatStatus[] = ['closed', 'finalized', 'finished']

// Module-level so Query keeps the options' identity while the org units are unchanged.
function toOrgUnitOptions(units: OrgUnit[]) {
  return units.map((unit) => ({ value: unit.id, label: unit.name }))
}

/** Body of the retreat detail "Đăng ký" tab (the shell owns the header, steps and tabs). */
function RegistrationsTab({
  retreat,
  claims,
  initialOrgUnitId,
}: {
  retreat: Retreat
  claims: AuthClaims
  initialOrgUnitId: string | null
}) {
  const [filters, setFilters] = useState<RegistrationFilterState>({
    ...INITIAL_REGISTRATION_FILTERS,
    orgUnitId: initialOrgUnitId,
  })
  const [proxyOpen, setProxyOpen] = useState(false)
  const [rejectIds, setRejectIds] = useState<string[] | null>(null)
  const [cancelId, setCancelId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  // Giáo đoàn admins are scoped by the Worker; only hệ phái sees the org column and filter.
  const showOrgUnit = isHePhaiScope(claims) && retreat.type === 'he_phai'
  const orgUnits = useQuery({ ...orgUnitsQuery(), enabled: showOrgUnit, select: toOrgUnitOptions })

  const list = useInfiniteQuery(retreatRegistrationsQuery(retreat.id, toListFilters(filters)))
  const items = list.data?.items ?? []
  const selection = useAdminListSelection(list.data?.ids ?? [])

  const { review, cancel } = useRegistrationMutations(retreat.id, claims)
  const { mutate: reviewMutate } = review
  const { mutate: cancelMutate } = cancel

  // R31: a giáo đoàn retreat takes rooms here (a hệ phái retreat's are on Tổng hợp).
  const { room } = useOrgListMutations(retreat, claims)
  const { mutateAsync: saveRoom } = room
  const commitRoom = useCallback((id: string, value: string) => saveRoom({ id, room: value }), [saveRoom])
  const roomRetreatStatus =
    retreat.type === 'giao_doan' && ROOM_RETREAT_STATUSES.includes(retreat.status) ? retreat.status : null

  const runReview = useCallback(
    (variables: ReviewVariables, onDone?: () => void) => {
      setActionError(null)
      reviewMutate(variables, {
        onSuccess: onDone,
        onError: (error) => setActionError(registrationErrorMessage(error)),
      })
    },
    [reviewMutate],
  )
  const toggle = selection.toggle
  const approveRow = useCallback((id: string) => runReview({ ids: [id], status: 'approved' }), [runReview])
  const resetRow = useCallback((id: string) => runReview({ ids: [id], status: 'pending' }), [runReview])
  const rejectRow = useCallback((id: string) => {
    setActionError(null)
    setRejectIds([id])
  }, [])
  const cancelRow = useCallback((id: string) => {
    setActionError(null)
    setCancelId(id)
  }, [])

  const changeFilters = (patch: Partial<RegistrationFilterState>) =>
    setFilters((prev) => ({ ...prev, ...patch }))

  const modalOpen = rejectIds !== null || cancelId !== null
  const busyIds: ReadonlySet<string> = review.isPending
    ? new Set(review.variables.ids)
    : cancel.isPending
      ? new Set([cancel.variables])
      : NO_IDS

  return (
    <Stack>
      {retreat.type === 'he_phai' ? (
        <OrgListStatusStrip
          retreat={retreat}
          claims={claims}
          orgUnitId={isHePhaiScope(claims) ? filters.orgUnitId : claims.orgUnitId}
        />
      ) : (
        <GiaoDoanFinalizeBar
          retreat={retreat}
          claims={claims}
          pendingCount={list.data?.stats?.pending ?? null}
        />
      )}
      <RegistrationStatsStrip stats={list.data?.stats ?? null} />

      <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
        <RegistrationFilters
          filters={filters}
          onChange={changeFilters}
          orgUnitOptions={showOrgUnit ? (orgUnits.data ?? []) : null}
        />
        <Group gap="sm" align="flex-start" wrap="wrap">
          {retreat.quyenDangKy !== 'tu_dang_ky' && (
            <Button variant="light" onClick={() => setProxyOpen(true)}>
              {m.admin_retreat_registrations_proxy_title()}
            </Button>
          )}
          {roomRetreatStatus && (
            <RetreatImportRoomsButton retreatId={retreat.id} onImported={() => void list.refetch()} />
          )}
          <RetreatExportMenu
            retreatId={retreat.id}
            retreatType={retreat.type}
            isHePhaiScope={isHePhaiScope(claims)}
          />
        </Group>
      </Group>

      {selection.selectedCount > 0 && (
        <RegistrationBulkBar
          count={selection.selectedCount}
          loading={review.isPending}
          onApprove={() =>
            runReview({ ids: [...selection.selectedIds], status: 'approved' }, selection.clear)
          }
          onReject={() => {
            setActionError(null)
            setRejectIds([...selection.selectedIds])
          }}
        />
      )}

      {actionError && !modalOpen && (
        <Alert color="red" role="alert">
          {actionError}
        </Alert>
      )}
      {room.error && (
        <Alert color="red" role="alert">
          {orgListErrorMessage(room.error)}
        </Alert>
      )}

      {list.isError && (
        <Stack gap="xs" align="flex-start">
          <QueryErrorAlert error={list.error} />
          <Button variant="default" size="xs" loading={list.isFetching} onClick={() => void list.refetch()}>
            {m.retreat_review_retry()}
          </Button>
        </Stack>
      )}

      {!(list.isError && !list.data) && (
        <>
          <RegistrationTable
            items={items}
            extraFields={retreat.extraFields}
            showOrgUnit={showOrgUnit}
            roomRetreatStatus={roomRetreatStatus}
            loading={list.isPending}
            refreshing={list.isPlaceholderData}
            sort={filters}
            onSort={(column: RegistrationListSort) => changeFilters(nextSort(filters, column))}
            selection={selection}
            busyIds={busyIds}
            onToggle={toggle}
            onApprove={approveRow}
            onReject={rejectRow}
            onReset={resetRow}
            onCancel={cancelRow}
            onRoomCommit={commitRoom}
          />
          <AdminLoadMoreSentinel
            hasMore={list.hasNextPage}
            isFetching={list.isFetching}
            onLoadMore={() => void list.fetchNextPage()}
          />
        </>
      )}

      <ProxyRegistrationModal
        opened={proxyOpen}
        onClose={() => setProxyOpen(false)}
        retreat={retreat}
        claims={claims}
      />

      <RejectRegistrationsModal
        opened={rejectIds !== null}
        loading={review.isPending}
        error={actionError}
        onClose={() => setRejectIds(null)}
        onConfirm={(rejectionReason) =>
          rejectIds &&
          runReview({ ids: rejectIds, status: 'rejected', rejectionReason }, () => {
            setRejectIds(null)
            selection.clear()
          })
        }
      />

      <CancelRegistrationModal
        opened={cancelId !== null}
        loading={cancel.isPending}
        error={actionError}
        onClose={() => setCancelId(null)}
        onConfirm={() => {
          if (!cancelId) return
          setActionError(null)
          cancelMutate(cancelId, {
            onSuccess: () => setCancelId(null),
            onError: (error) => setActionError(registrationErrorMessage(error)),
          })
        }}
      />
    </Stack>
  )
}

/** `orgUnitId` pre-selects the Giáo đoàn filter (the "Xem" link of Tổng hợp). */
export function RetreatRegistrationsPage({
  retreatId,
  orgUnitId = null,
}: {
  retreatId: string
  orgUnitId?: string | null
}) {
  const claim = useAdminClaim()
  const claims = claim.status === 'admin' ? { role: claim.role, orgUnitId: claim.orgUnitId } : null
  const manageRetreats = claims !== null && canManageRetreats(claims)

  // Cached by the shell, which loads the same retreat for its header.
  const retreat = useQuery({ ...retreatQuery(retreatId), enabled: manageRetreats })

  if (claim.status === 'denied' || (claims && !manageRetreats)) return <AdminDenied />
  if (retreat.isError) return <QueryErrorAlert error={retreat.error} />
  if (!claims || !retreat.data) return <Loader aria-label="loading" />

  return <RegistrationsTab retreat={retreat.data} claims={claims} initialOrgUnitId={orgUnitId} />
}
