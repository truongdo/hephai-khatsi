import { Loader, Stack } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { Outlet } from '@tanstack/react-router'
import { useAdminClaim } from '#/auth/useAdminClaim'
import { AdminDenied } from '#/components/admin/AdminDenied'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import {
  canAccessOrgUnit,
  canManageRetreats,
  isHePhaiScope,
} from '#/domain/authClaims'
import { isoToGmt7Date } from '#/domain/gmt7Date'
import { retreatDisplayStatus } from '#/domain/retreatLifecycle'
import { retreatQuery } from '#/query/adminQueries'
import { RetreatActionsPanel } from '../orgList/RetreatActionsPanel'
import { RetreatDetailHeader } from './RetreatDetailHeader'
import { RetreatDetailTabs } from './RetreatDetailTabs.tsx'
import { visibleRetreatTabs } from './retreatDetailTabs'
import { RetreatLifecycleBar } from './RetreatLifecycleBar'

/** Header, lifecycle bar and tab links of a retreat; the tab body is the `<Outlet />`. */
export function RetreatDetailShell({ retreatId }: { retreatId: string }) {
  const claim = useAdminClaim()

  const manageRetreats =
    claim.status === 'admin' &&
    canManageRetreats({ role: claim.role, orgUnitId: claim.orgUnitId })

  const retreat = useQuery({
    ...retreatQuery(retreatId),
    enabled: manageRetreats,
  })

  if (claim.status === 'admin' && !manageRetreats) {
    return <AdminDenied />
  }
  if (claim.status !== 'admin' || retreat.isPending) {
    return <Loader aria-label="loading" />
  }
  if (retreat.isError) {
    return <QueryErrorAlert error={retreat.error} />
  }

  const claims = { role: claim.role, orgUnitId: claim.orgUnitId }
  const isHePhaiScoped = isHePhaiScope(claims)
  const displayStatus = retreatDisplayStatus(
    retreat.data,
    isoToGmt7Date(new Date().toISOString()),
  )

  return (
    <Stack>
      <RetreatDetailHeader
        retreat={retreat.data}
        displayStatus={displayStatus}
        canManage={canAccessOrgUnit(claims, retreat.data.orgUnitId)}
        claims={claims}
      />
      <RetreatLifecycleBar status={displayStatus} />
      <RetreatDetailTabs
        retreatId={retreatId}
        tabs={visibleRetreatTabs({
          retreatType: retreat.data.type,
          isHePhaiScoped,
        })}
      />
      <Outlet />
      {retreat.data.status !== 'draft' && <RetreatActionsPanel retreatId={retreatId} />}
    </Stack>
  )
}
