import { Loader } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useAdminClaim } from '#/auth/useAdminClaim'
import { AdminDenied } from '#/components/admin/AdminDenied'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import { RetreatSummaryBody } from '#/components/admin/retreat/summary/RetreatSummaryBody'
import { canManageRetreats, isHePhaiScope } from '#/domain/authClaims'
import { retreatQuery } from '#/query/adminQueries'

/** Body of the retreat detail "Tổng hợp" tab: hệ phái only, on a hệ phái retreat. */
export function RetreatSummaryPage({ retreatId }: { retreatId: string }) {
  const claim = useAdminClaim()
  const claims = claim.status === 'admin' ? { role: claim.role, orgUnitId: claim.orgUnitId } : null
  const allowed = claims !== null && canManageRetreats(claims) && isHePhaiScope(claims)

  // Cached by the shell, which loads the same retreat for its header.
  const retreat = useQuery({ ...retreatQuery(retreatId), enabled: allowed })

  if (claim.status === 'denied' || (claims && !allowed)) return <AdminDenied />
  if (retreat.isError) return <QueryErrorAlert error={retreat.error} />
  if (!claims || !retreat.data) return <Loader aria-label="loading" />
  if (retreat.data.type !== 'he_phai') return <AdminDenied />

  return <RetreatSummaryBody retreat={retreat.data} claims={claims} />
}
