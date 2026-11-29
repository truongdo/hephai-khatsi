import { createFileRoute } from '@tanstack/react-router'
import { RetreatAttendancePage } from '#/components/admin/RetreatAttendancePage'

export const Route = createFileRoute('/admin/retreats/$id/attendance')({
  component: RetreatAttendanceRoute,
})

function RetreatAttendanceRoute() {
  const { id } = Route.useParams()
  return <RetreatAttendancePage retreatId={id} />
}
