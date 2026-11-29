import { createFileRoute } from '@tanstack/react-router'
import { RetreatSummaryPage } from '#/components/admin/RetreatSummaryPage'

export const Route = createFileRoute('/admin/retreats/$id/summary')({
  component: RetreatSummaryRoute,
})

function RetreatSummaryRoute() {
  const { id } = Route.useParams()
  return <RetreatSummaryPage retreatId={id} />
}
