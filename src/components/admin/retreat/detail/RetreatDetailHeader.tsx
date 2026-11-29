import { Button, Group, Stack, Text, Title } from '@mantine/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CopyRetreatRegistrationLinkButton } from '#/components/admin/CopyRetreatRegistrationLinkButton'
import { ButtonLink } from '#/components/routing/MantineRouterLinks'
import type { AuthClaims } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import { m } from '#/paraglide/messages'
import { adminKeys } from '#/query/adminKeys'
import { orgUnitsQuery } from '#/query/adminQueries'
import { closeRetreat } from '#/use-cases/closeRetreat'
import { openRetreat } from '#/use-cases/openRetreat'
import {
  formatDateRange,
  retreatTypeLabel,
  type RetreatDisplayStatus,
} from '../retreatLabels'
import { RetreatStatusBadge } from '../RetreatStatusBadge'

function useRetreatLevelLabel(retreat: Retreat): string {
  const orgUnits = useQuery({
    ...orgUnitsQuery(),
    enabled: retreat.orgUnitId !== null,
  })
  const orgUnitName = orgUnits.data?.find((unit) => unit.id === retreat.orgUnitId)?.name
  return orgUnitName ?? retreatTypeLabel(retreat.type)
}

export function RetreatDetailHeader({
  retreat,
  displayStatus,
  canManage,
  claims,
}: {
  retreat: Retreat
  displayStatus: RetreatDisplayStatus
  canManage: boolean
  claims: AuthClaims
}) {
  const queryClient = useQueryClient()
  const levelLabel = useRetreatLevelLabel(retreat)

  const statusMutation = useMutation({
    mutationFn: () =>
      retreat.status === 'open'
        ? closeRetreat(claims, retreat.id)
        : openRetreat(claims, retreat.id),
    onSuccess: async (saved) => {
      queryClient.setQueryData(adminKeys.retreat(saved.id), saved)
      await queryClient.invalidateQueries({
        queryKey: [...adminKeys.all, 'retreats'],
      })
    },
  })

  const canOpen = retreat.status === 'draft' || retreat.status === 'closed'
  const canClose = retreat.status === 'open'

  return (
    <Stack gap="xs">
      <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
        <Stack gap={4}>
          <Group gap="sm" align="center">
            <Title order={2}>{retreat.name}</Title>
            <RetreatStatusBadge status={displayStatus} />
          </Group>
          <Text size="sm" c="dimmed">
            {[
              levelLabel,
              formatDateRange(retreat.thoiGianBatDau, retreat.thoiGianKetThuc),
              retreat.diaDiem,
            ].join(' · ')}
          </Text>
        </Stack>
        <Group gap="sm" wrap="wrap">
          <CopyRetreatRegistrationLinkButton retreatId={retreat.id} />
          {canManage && (
            <ButtonLink
              to="/admin/retreats/$id/edit"
              params={{ id: retreat.id }}
              variant="default"
            >
              {m.retreat_form_detail_edit()}
            </ButtonLink>
          )}
          {canManage && (canOpen || canClose) && (
            <Button
              variant="outline"
              loading={statusMutation.isPending}
              onClick={() => statusMutation.mutate()}
            >
              {canClose ? m.admin_retreats_close() : m.admin_retreats_open()}
            </Button>
          )}
        </Group>
      </Group>
      {statusMutation.error && (
        <Text c="red" size="sm" role="alert">
          {statusMutation.error.message}
        </Text>
      )}
    </Stack>
  )
}
