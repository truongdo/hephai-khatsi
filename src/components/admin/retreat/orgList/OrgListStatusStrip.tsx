import { Alert, Badge, Button, Group, Paper, Skeleton, Stack, Text } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import type { AuthClaims } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import { effectiveOrgListStatus } from '#/domain/retreatOrgList'
import { canActOnOrgList, orgListSendBlock } from '#/domain/retreatOrgListAccess'
import { m } from '#/paraglide/messages'
import { retreatOrgListQuery } from '#/query/retreatOrgListQueries'
import { formatGmt7DateTime } from '../retreatLabels'
import {
  ORG_LIST_STATUS_COLOR,
  orgListErrorMessage,
  orgListStatusLabel,
  sendBlockLabel,
} from './orgListLabels'
import { SendOrgListModal } from './SendOrgListModal'
import { useOrgListMutations } from './useOrgListMutations'

type OrgListStatusStripProps = {
  retreat: Retreat
  claims: AuthClaims
  /**
   * The Giáo đoàn whose list the strip shows: the giáo đoàn admin's own, or the one
   * hệ phái filtered on. Null when hệ phái sees every Giáo đoàn.
   */
  orgUnitId: string | null
}

function OrgListState({ retreat, claims, orgUnitId }: OrgListStatusStripProps & { orgUnitId: string }) {
  const query = useQuery(retreatOrgListQuery(retreat.id))
  const { send } = useOrgListMutations(retreat, claims)
  const [confirmOpen, setConfirmOpen] = useState(false)

  if (query.isError) {
    return (
      <Stack gap="xs" align="flex-start">
        <QueryErrorAlert error={query.error} />
        <Button variant="default" size="xs" loading={query.isFetching} onClick={() => void query.refetch()}>
          {m.retreat_review_retry()}
        </Button>
      </Stack>
    )
  }
  if (!query.data) return <Skeleton height={52} />

  const item = query.data.items.find((entry) => entry.orgUnit.id === orgUnitId)
  const list = item?.list ?? null
  const status = effectiveOrgListStatus(list?.status)
  const approvedCount = item?.approvedCount ?? 0

  const open = retreat.status !== 'finalized' && retreat.status !== 'finished'
  const showSend =
    open && canActOnOrgList(claims, orgUnitId) && (status === 'chua_gui' || status === 'da_tra_lai')
  const block = orgListSendBlock({
    retreat,
    registrationCount: item?.registrationCount ?? 0,
    pendingCount: item?.pendingCount ?? 0,
  })

  const closeConfirm = () => {
    setConfirmOpen(false)
    send.reset()
  }

  return (
    <Paper withBorder p="sm" radius="md">
      <Group justify="space-between" align="center" wrap="wrap" gap="sm">
        <Group gap="sm">
          <Text fw={600}>{m.retreat_orglist_strip_label()}</Text>
          <Badge color={ORG_LIST_STATUS_COLOR[status]} variant="light" radius="sm">
            {orgListStatusLabel(status)}
          </Badge>
          {list?.sentAt && status !== 'chua_gui' && status !== 'da_tra_lai' && (
            <Text size="sm" c="dimmed">
              {m.retreat_orglist_strip_sent_at({ time: formatGmt7DateTime(list.sentAt) })}
            </Text>
          )}
        </Group>
        {showSend && (
          <Group gap="sm">
            {block && (
              <Text size="sm" c="dimmed">
                {sendBlockLabel(block)}
              </Text>
            )}
            <Button disabled={block !== null} onClick={() => setConfirmOpen(true)}>
              {m.retreat_orglist_send()}
            </Button>
          </Group>
        )}
      </Group>
      {status === 'da_tra_lai' && list?.returnNote && (
        <Alert color="orange" variant="light" mt="sm">
          {m.retreat_orglist_strip_return_note({ note: list.returnNote })}
        </Alert>
      )}
      <SendOrgListModal
        opened={confirmOpen}
        loading={send.isPending}
        error={send.error ? orgListErrorMessage(send.error) : null}
        approvedCount={approvedCount}
        onClose={closeConfirm}
        onConfirm={() => send.mutate(orgUnitId, { onSuccess: closeConfirm })}
      />
    </Paper>
  )
}

/**
 * State of one Giáo đoàn's official list on the Đăng ký tab of a hệ phái retreat,
 * with "Gửi danh sách chính thức". Hệ phái without a Giáo đoàn filter sees a
 * pointer to Tổng hợp instead, where it decides the lists.
 */
export function OrgListStatusStrip({ retreat, claims, orgUnitId }: OrgListStatusStripProps) {
  if (orgUnitId === null) {
    return (
      <Alert color="teal" variant="light">
        {m.retreat_orglist_strip_hephai_info()}
      </Alert>
    )
  }
  return <OrgListState retreat={retreat} claims={claims} orgUnitId={orgUnitId} />
}
