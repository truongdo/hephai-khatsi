import { Loader } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useAdminClaim } from '#/auth/useAdminClaim'
import { AdminDenied } from '#/components/admin/AdminDenied'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import { RetreatAttendanceBody } from '#/components/admin/retreat/attendance/RetreatAttendanceBody'
import { canManageRetreats } from '#/domain/authClaims'
import { retreatQuery } from '#/query/adminQueries'

/** Body of the retreat detail "Điểm danh" tab (the shell owns the header and tabs). */
export function RetreatAttendancePage({ retreatId }: { retreatId: string }) {
  const claim = useAdminClaim()
  const claims = claim.status === 'admin' ? { role: claim.role, orgUnitId: claim.orgUnitId } : null
  const allowed = claims !== null && canManageRetreats(claims)

  // Cached by the shell, which loads the same retreat for its header.
  const retreat = useQuery({ ...retreatQuery(retreatId), enabled: allowed })

  if (claim.status === 'denied' || (claims && !allowed)) return <AdminDenied />
  if (retreat.isError) return <QueryErrorAlert error={retreat.error} />
  if (!claims || !retreat.data) return <Loader aria-label="loading" />

  return <RetreatAttendanceBody retreat={retreat.data} claims={claims} />
}
