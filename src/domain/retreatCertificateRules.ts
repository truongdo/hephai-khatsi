import type { RegistrationParticipation } from '#/domain/retreatRegistration'
import type { RetreatStatus } from '#/domain/retreat'

/** Member portal: show download when the retreat finished and this person completed (AC42). */
export function canShowElectronicCertificate(input: {
  retreatStatus: RetreatStatus
  participation: RegistrationParticipation | null
  certificateNumber: string | null | undefined
}): boolean {
  return (
    input.retreatStatus === 'finished' &&
    input.participation === 'completed' &&
    Boolean(input.certificateNumber)
  )
}
