import { createFileRoute } from '@tanstack/react-router'
import { RetreatFinishPage } from '#/components/admin/RetreatFinishPage'

export const Route = createFileRoute('/admin/retreats/$id/finish')({
  component: RetreatFinishRoute,
})

function RetreatFinishRoute() {
  const { id } = Route.useParams()
  return <RetreatFinishPage retreatId={id} />
}
