import { createFileRoute } from '@tanstack/react-router'
import { RetreatRegistrationsPage } from '#/components/admin/RetreatRegistrationsPage'

export const Route = createFileRoute('/admin/retreats/$id/registrations')({
  validateSearch: (search: Record<string, unknown>): { orgUnitId?: string } =>
    typeof search.orgUnitId === 'string' && search.orgUnitId ? { orgUnitId: search.orgUnitId } : {},
  component: RetreatRegistrationsRoute,
})

function RetreatRegistrationsRoute() {
  const { id } = Route.useParams()
  const { orgUnitId } = Route.useSearch()
  return <RetreatRegistrationsPage retreatId={id} orgUnitId={orgUnitId} />
}
