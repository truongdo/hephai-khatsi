import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { RetreatPortalOpenList } from '#/components/registration/RetreatPortalOpenList'
import { m } from '#/paraglide/messages'
import { openRetreatsQuery } from '#/query/publicRetreatQueries'

export const Route = createFileRoute('/k/')({
  component: KIndexRoute,
})

function KIndexRoute() {
  const navigate = Route.useNavigate()
  const openQuery = useQuery(openRetreatsQuery())

  return (
    <RetreatPortalOpenList
      items={openQuery.data ?? []}
      loading={openQuery.isPending}
      error={openQuery.isError ? m.retreat_portal_error_generic() : null}
      onRegister={(retreatId) =>
        void navigate({ to: '/k/verify', search: { retreatId } })
      }
      onLookupMine={() => void navigate({ to: '/k/verify', search: { next: 'cua-toi' } })}
    />
  )
}
