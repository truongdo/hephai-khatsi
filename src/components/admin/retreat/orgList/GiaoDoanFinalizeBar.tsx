import { Button, Group, Text } from '@mantine/core'
import { useState } from 'react'
import type { AuthClaims } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import { canFinalizeGiaoDoan, canFinalizeRetreat } from '#/domain/retreatOrgListAccess'
import { m } from '#/paraglide/messages'
import { orgListErrorMessage } from './orgListLabels'
import { FinalizeRetreatModal } from './FinalizeRetreatModal'
import { useOrgListMutations } from './useOrgListMutations'

const NO_ORG_UNITS: never[] = []

/**
 * "Chốt danh sách" of a giáo đoàn retreat (R21): no send / accept step, so it
 * sits on the Đăng ký tab once registration is closed and nothing is pending.
 * `pendingCount` comes from the registration stats (null until they load).
 */
export function GiaoDoanFinalizeBar({
  retreat,
  claims,
  pendingCount,
}: {
  retreat: Retreat
  claims: AuthClaims
  pendingCount: number | null
}) {
  const { finalize } = useOrgListMutations(retreat, claims)
  const [confirmOpen, setConfirmOpen] = useState(false)

  if (retreat.status !== 'closed' || !canFinalizeRetreat(claims, retreat)) return null

  const enabled = pendingCount !== null && canFinalizeGiaoDoan(retreat, pendingCount)

  const close = () => {
    setConfirmOpen(false)
    finalize.reset()
  }

  return (
    <Group justify="flex-end" gap="sm">
      {pendingCount !== null && pendingCount > 0 && (
        <Text size="sm" c="dimmed">
          {m.retreat_orglist_block_pending()}
        </Text>
      )}
      <Button disabled={!enabled} onClick={() => setConfirmOpen(true)}>
        {m.retreat_orglist_finalize()}
      </Button>
      <FinalizeRetreatModal
        opened={confirmOpen}
        loading={finalize.isPending}
        error={finalize.error ? orgListErrorMessage(finalize.error) : null}
        notAcceptedOrgUnits={NO_ORG_UNITS}
        onClose={close}
        onConfirm={() => finalize.mutate(undefined, { onSuccess: close })}
      />
    </Group>
  )
}
