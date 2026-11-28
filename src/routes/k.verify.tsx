import { createFileRoute } from '@tanstack/react-router'
import { MemberVerifyForm } from '#/components/registration/MemberVerifyForm'
import { startMemberSession } from '#/use-cases/startMemberSession'
import { verifyMemberSession } from '#/use-cases/verifyMemberSession'

type VerifySearch = {
  retreatId?: string
  next?: 'cua-toi'
}

export const Route = createFileRoute('/k/verify')({
  validateSearch: (search: Record<string, unknown>): VerifySearch => ({
    retreatId:
      typeof search.retreatId === 'string' && search.retreatId ? search.retreatId : undefined,
    next: search.next === 'cua-toi' ? 'cua-toi' : undefined,
  }),
  component: KVerifyRoute,
})

function KVerifyRoute() {
  const { retreatId } = Route.useSearch()
  const navigate = Route.useNavigate()

  return (
    <MemberVerifyForm
      onStart={startMemberSession}
      onVerify={async (input) => {
        await verifyMemberSession(input)
        if (retreatId) {
          await navigate({ to: '/k/register/$retreatId', params: { retreatId } })
        } else {
          await navigate({ to: '/k/cua-toi' })
        }
      }}
    />
  )
}
