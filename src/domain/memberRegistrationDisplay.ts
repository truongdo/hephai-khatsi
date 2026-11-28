import type {
  RegistrationParticipation,
  RegistrationStatus,
  RetreatRegistration,
} from './retreatRegistration'

/**
 * Member-facing status for Khoá tu của tôi (spec 6.3 wording).
 * Prefer participation once set (after finalize / finish); otherwise registration status.
 */
export type MemberRegistrationDisplayStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'official'
  | 'not_official'
  | 'withdrawn'
  | 'completed'
  | 'not_passed'

export function memberRegistrationDisplayStatus(
  registration: Pick<RetreatRegistration, 'status' | 'participation'>,
): MemberRegistrationDisplayStatus {
  const participation: RegistrationParticipation | null = registration.participation
  if (participation) return participation

  const status: RegistrationStatus = registration.status
  return status
}
