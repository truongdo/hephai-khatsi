import { retreatAttendanceRepo } from '#/repositories/retreatAttendanceRepo'

/** Record presence by QR token (R36–R39, AC30–AC32). Authz is enforced on the Worker. */
export function scanRetreatAttendance(input: {
  retreatId: string
  sessionId: string
  qrToken: string
}) {
  return retreatAttendanceRepo.scan(input)
}
