import { Navigate, createFileRoute } from '@tanstack/react-router'
import { useAdminClaim } from '#/auth/useAdminClaim'
import { canManageDirectory, canManageRetreats } from '#/domain/authClaims'

export const Route = createFileRoute('/admin/')({
  component: AdminIndexPage,
})

function AdminIndexPage() {
  const claim = useAdminClaim()

  if (claim.status !== 'admin') return null

  const claims = { role: claim.role, orgUnitId: claim.orgUnitId }

  if (canManageDirectory(claims)) {
    return <Navigate to="/admin/temples" />
  }
  if (canManageRetreats(claims)) {
    return <Navigate to="/admin/retreats" />
  }
  // The remaining role is kiem_soat, whose only screen is the scan page.
  return <Navigate to="/admin/diem-danh" />
}
