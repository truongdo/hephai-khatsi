import { Loader, Stack, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useAdminClaim } from '#/auth/useAdminClaim'
import { AdminDenied } from '#/components/admin/AdminDenied'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import { RetreatCardsBody } from '#/components/admin/retreat/cards/RetreatCardsBody'
import { canManageRetreats } from '#/domain/authClaims'
import { m } from '#/paraglide/messages'
import { retreatQuery } from '#/query/adminQueries'

export function RetreatCardsPage({ retreatId }: { retreatId: string }) {
  const claim = useAdminClaim()
  const claims = claim.status === 'admin' ? { role: claim.role, orgUnitId: claim.orgUnitId } : null
  const allowed = claims !== null && canManageRetreats(claims)

  const retreat = useQuery({ ...retreatQuery(retreatId), enabled: allowed })

  if (claim.status === 'denied' || (claims && !allowed)) return <AdminDenied />
  if (retreat.isError) return <QueryErrorAlert error={retreat.error} />
  if (!claims || !retreat.data) return <Loader aria-label="loading" />

  return (
    <Stack gap="md">
      <Title order={3}>{m.retreat_card_title()}</Title>
      <RetreatCardsBody retreat={retreat.data} claims={claims} />
    </Stack>
  )
}
