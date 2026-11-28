import { createFileRoute } from '@tanstack/react-router'
import { RetreatCardsPage } from '#/components/admin/RetreatCardsPage'

export const Route = createFileRoute('/admin/retreats/$id/cards')({
  component: RetreatCardsRoute,
})

function RetreatCardsRoute() {
  const { id } = Route.useParams()
  return <RetreatCardsPage retreatId={id} />
}
