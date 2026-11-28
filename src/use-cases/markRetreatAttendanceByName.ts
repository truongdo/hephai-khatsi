import { retreatAttendanceRepo } from '#/repositories/retreatAttendanceRepo'

/** Record presence when the attendee forgot their card (AC33). Authz on the Worker. */
export function markRetreatAttendanceByName(input: {
  retreatId: string
  sessionId: string
  registrationId: string
}) {
  return retreatAttendanceRepo.mark(input)
}
