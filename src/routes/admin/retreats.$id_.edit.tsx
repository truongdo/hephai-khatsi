import { createFileRoute } from '@tanstack/react-router'
import { RetreatFormPage } from '#/components/admin/RetreatFormPage'

// `$id_` keeps the form outside the detail shell (no tabs above the form) while
// the URL stays /admin/retreats/$id/edit.
export const Route = createFileRoute('/admin/retreats/$id_/edit')({
  component: RetreatEditRoute,
})

function RetreatEditRoute() {
  const { id } = Route.useParams()
  return <RetreatFormPage mode="edit" retreatId={id} />
}
