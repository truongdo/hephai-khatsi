import type { AuthClaims } from '#/domain/authClaims'
import { canManageRetreats } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import { retreatAttendanceRepo } from '#/repositories/retreatAttendanceRepo'

/** Manual present / absent for an elapsed session (R40, AC33). */
export function setRetreatAttendance(input: {
  claims: AuthClaims
  retreatId: string
  sessionId: string
  registrationId: string
  present: boolean
}) {
  if (!canManageRetreats(input.claims)) {
    throw new DomainError('FORBIDDEN', 'Not allowed to edit attendance')
  }
  return retreatAttendanceRepo.set({
    retreatId: input.retreatId,
    sessionId: input.sessionId,
    registrationId: input.registrationId,
    present: input.present,
  })
}
