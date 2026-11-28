import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { AuthClaims } from '#/domain/authClaims'
import { adminKeys } from '#/query/adminKeys'
import { retreatOrgListKeys } from '#/query/retreatOrgListKeys'
import { retreatRegistrationKeys } from '#/query/retreatRegistrationKeys'
import type { RegistrationReviewStatus } from '#/repositories/retreatRegistrationRepo'
import { cancelRetreatRegistration } from '#/use-cases/cancelRetreatRegistration'
import { reviewRetreatRegistrations } from '#/use-cases/reviewRetreatRegistrations'

export type ReviewVariables = {
  ids: string[]
  status: RegistrationReviewStatus
  rejectionReason?: string | null
}

/**
 * Review and cancel of the Đăng ký tab. Each write refetches the retreat's
 * registration queries (rows and stats move together) and stays pending until
 * they are back, so the buttons show progress until the table is right.
 */
export function useRegistrationMutations(retreatId: string, claims: AuthClaims) {
  const queryClient = useQueryClient()
  // The org lists carry the per-Giáo đoàn counts the "send list" button depends on.
  const refreshRegistrations = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: retreatRegistrationKeys.all(retreatId) }),
      queryClient.invalidateQueries({ queryKey: retreatOrgListKeys.byRetreat(retreatId) }),
    ])

  const review = useMutation({
    mutationFn: (variables: ReviewVariables) => reviewRetreatRegistrations({ claims, ...variables }),
    onSuccess: refreshRegistrations,
  })

  const cancel = useMutation({
    mutationFn: (id: string) => cancelRetreatRegistration({ claims, id }),
    // The retreats list shows the registration count.
    onSuccess: () =>
      Promise.all([
        refreshRegistrations(),
        queryClient.invalidateQueries({ queryKey: [...adminKeys.all, 'retreats'] }),
      ]),
  })

  return { review, cancel }
}
