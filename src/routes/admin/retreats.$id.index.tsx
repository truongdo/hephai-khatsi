import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/admin/retreats/$id/')({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/admin/retreats/$id/registrations',
      params: { id: params.id },
      replace: true,
    })
  },
})
