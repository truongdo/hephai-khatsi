import { createFileRoute } from '@tanstack/react-router'
import { AttendanceScanPage } from '#/components/admin/attendanceScan/AttendanceScanPage'

export const Route = createFileRoute('/admin/diem-danh')({
  validateSearch: (search: Record<string, unknown>): { retreatId?: string } => ({
    retreatId:
      typeof search.retreatId === 'string' && search.retreatId ? search.retreatId : undefined,
  }),
  component: DiemDanhRoute,
})

function DiemDanhRoute() {
  const { retreatId } = Route.useSearch()
  return <AttendanceScanPage initialRetreatId={retreatId} />
}
