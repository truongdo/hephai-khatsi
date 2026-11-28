import { Alert, Button, Group, Stack, Text, Title } from '@mantine/core'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { AdminLoadMoreSentinel } from '#/components/admin/AdminLoadMoreSentinel'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import { RetreatExportMenu } from '#/components/admin/retreat/exports/RetreatExportMenu'
import { RetreatImportRoomsButton } from '#/components/admin/retreat/exports/RetreatImportRoomsButton'
import { isHePhaiScope, type AuthClaims } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import { canDecideOrgLists, canFinalizeHePhai } from '#/domain/retreatOrgListAccess'
import { m } from '#/paraglide/messages'
import { retreatSummaryQuery } from '#/query/retreatOrgListQueries'
import { FinalizeRetreatModal } from '../orgList/FinalizeRetreatModal'
import { orgListErrorMessage } from '../orgList/orgListLabels'
import { ReturnOrgListModal } from '../orgList/ReturnOrgListModal'
import { useOrgListMutations } from '../orgList/useOrgListMutations'
import { AcceptedAttendeesTable } from './AcceptedAttendeesTable'
import { OrgListSummaryTable } from './OrgListSummaryTable'

type ReturnTarget = { id: string; name: string }

/**
 * Body of the "Tổng hợp" tab of a hệ phái retreat: the Giáo đoàn lists to accept or
 * return, then the combined accepted list with the room typed in place, and "Chốt
 * danh sách". One request loads the table and the first page of attendees.
 */
export function RetreatSummaryBody({ retreat, claims }: { retreat: Retreat; claims: AuthClaims }) {
  const [returnTarget, setReturnTarget] = useState<ReturnTarget | null>(null)
  const [finalizeOpen, setFinalizeOpen] = useState(false)

  const summary = useInfiniteQuery(retreatSummaryQuery(retreat.id))
  const { accept, returnList, finalize, room } = useOrgListMutations(retreat, claims)
  const { mutate: acceptMutate } = accept
  const { mutateAsync: saveRoom } = room

  const acceptList = useCallback((orgUnitId: string) => acceptMutate(orgUnitId), [acceptMutate])
  const askReturn = useCallback((orgUnit: ReturnTarget) => setReturnTarget(orgUnit), [])
  const commitRoom = useCallback((id: string, value: string) => saveRoom({ id, room: value }), [saveRoom])

  if (summary.isError && !summary.data) {
    return (
      <Stack gap="xs" align="flex-start">
        <QueryErrorAlert error={summary.error} />
        <Button variant="default" size="xs" loading={summary.isFetching} onClick={() => void summary.refetch()}>
          {m.retreat_review_retry()}
        </Button>
      </Stack>
    )
  }

  const view = summary.data
  const acceptedListCount = view?.acceptedListCount ?? 0
  const canFinalize = retreat.status === 'closed' && canDecideOrgLists(claims)
  const busyOrgUnitId = accept.isPending
    ? accept.variables
    : returnList.isPending
      ? returnList.variables.orgUnitId
      : null
  const actionError = accept.error ?? room.error

  const closeReturn = () => {
    setReturnTarget(null)
    returnList.reset()
  }
  const closeFinalize = () => {
    setFinalizeOpen(false)
    finalize.reset()
  }

  return (
    <Stack>
      {actionError && (
        <Alert color="red" role="alert">
          {orgListErrorMessage(actionError)}
        </Alert>
      )}

      <OrgListSummaryTable
        retreat={retreat}
        items={view?.items ?? []}
        loading={summary.isPending}
        busyOrgUnitId={busyOrgUnitId}
        onAccept={acceptList}
        onReturn={askReturn}
      />

      <Group justify="space-between" align="center" wrap="wrap" gap="sm">
        <Title order={4}>{m.retreat_orglist_accepted_title()}</Title>
        <Group gap="sm" align="center" wrap="wrap">
          <RetreatImportRoomsButton retreatId={retreat.id} onImported={() => void summary.refetch()} />
          <RetreatExportMenu
            retreatId={retreat.id}
            retreatType={retreat.type}
            isHePhaiScope={isHePhaiScope(claims)}
          />
          {canFinalize && (
            <>
              {acceptedListCount < 1 && (
                <Text size="sm" c="dimmed">
                  {m.retreat_orglist_block_none_accepted()}
                </Text>
              )}
              <Button disabled={!canFinalizeHePhai(retreat, acceptedListCount)} onClick={() => setFinalizeOpen(true)}>
                {m.retreat_orglist_finalize()}
              </Button>
            </>
          )}
        </Group>
      </Group>

      <AcceptedAttendeesTable
        attendees={view?.attendees ?? []}
        loading={summary.isPending}
        retreatStatus={retreat.status}
        onRoomCommit={commitRoom}
      />
      <AdminLoadMoreSentinel
        hasMore={summary.hasNextPage}
        isFetching={summary.isFetching}
        onLoadMore={() => void summary.fetchNextPage()}
      />

      <ReturnOrgListModal
        opened={returnTarget !== null}
        orgUnitName={returnTarget?.name ?? ''}
        loading={returnList.isPending}
        error={returnList.error ? orgListErrorMessage(returnList.error) : null}
        onClose={closeReturn}
        onConfirm={(note) =>
          returnTarget && returnList.mutate({ orgUnitId: returnTarget.id, note }, { onSuccess: closeReturn })
        }
      />

      <FinalizeRetreatModal
        opened={finalizeOpen}
        loading={finalize.isPending}
        error={finalize.error ? orgListErrorMessage(finalize.error) : null}
        notAcceptedOrgUnits={view?.notAcceptedOrgUnits ?? []}
        onClose={closeFinalize}
        onConfirm={() => finalize.mutate(undefined, { onSuccess: closeFinalize })}
      />
    </Stack>
  )
}
