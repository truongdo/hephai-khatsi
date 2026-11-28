import { createFileRoute } from '@tanstack/react-router'
import { RetreatDetailShell } from '#/components/admin/retreat/detail/RetreatDetailShell'

export const Route = createFileRoute('/admin/retreats/$id')({
  component: RetreatDetailRoute,
})

function RetreatDetailRoute() {
  const { id } = Route.useParams()
  return <RetreatDetailShell retreatId={id} />
}
