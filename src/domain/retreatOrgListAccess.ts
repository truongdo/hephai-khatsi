import { canAccessOrgUnit, canManageRetreats, isHePhaiScope, type AuthClaims } from './authClaims'
import { isDomainError } from './errors'
import type { Retreat } from './retreat'
import type { OrgListStatus } from './retreatOrgList'
import {
  assertCanAcceptOrgList,
  assertCanFinalizeGiaoDoan,
  assertCanFinalizeHePhai,
  assertCanReturnOrgList,
  assertCanSetRoom,
} from './retreatOrgListRules'
import type { RetreatRegistration } from './retreatRegistration'

// Client-side mirror of the Worker's checks (`authz/retreatOrgLists.ts`,
// `canActOnOrgPart`, `retreatOrgListRules.ts`) to enable or hide buttons. The
// Worker stays the authority; these only avoid offering what it would refuse.

type RetreatScope = Pick<Retreat, 'type' | 'orgUnitId'>

/** Send the list of one org unit (R18): hệ phái on behalf of any, a giáo đoàn admin for their own. */
export function canActOnOrgList(claims: AuthClaims, orgUnitId: string): boolean {
  return canManageRetreats(claims) && canAccessOrgUnit(claims, orgUnitId)
}

/** Accept / return org lists and finalize a hệ phái retreat (R19, R20): hệ phái scope only. */
export function canDecideOrgLists(claims: AuthClaims): boolean {
  return canManageRetreats(claims) && isHePhaiScope(claims)
}

/** Finalize: hệ phái for a hệ phái retreat (R20), the organizer for a giáo đoàn retreat (R21). */
export function canFinalizeRetreat(claims: AuthClaims, retreat: RetreatScope): boolean {
  if (retreat.type === 'he_phai') return canDecideOrgLists(claims)
  return canManageRetreats(claims) && canAccessOrgUnit(claims, retreat.orgUnitId)
}

export type SendBlockReason = 'not_closed' | 'no_registrations' | 'pending'

/** Why "Gửi danh sách chính thức" (R18) is disabled, or null when it can be sent. */
export function orgListSendBlock(input: {
  retreat: Pick<Retreat, 'status'>
  registrationCount: number
  pendingCount: number
}): SendBlockReason | null {
  if (input.retreat.status !== 'closed') return 'not_closed'
  if (input.registrationCount === 0) return 'no_registrations'
  if (input.pendingCount > 0) return 'pending'
  return null
}

function passes(check: () => void): boolean {
  try {
    check()
    return true
  } catch (error) {
    if (isDomainError(error)) return false
    throw error
  }
}

export function canAcceptOrgList(
  retreat: Pick<Retreat, 'type' | 'status'>,
  orgListStatus: OrgListStatus,
): boolean {
  return passes(() => assertCanAcceptOrgList({ retreat, orgListStatus }))
}

/** The note is checked when the user types it; this is about the list and retreat state. */
export function canReturnOrgList(
  retreat: Pick<Retreat, 'type' | 'status'>,
  orgListStatus: OrgListStatus,
): boolean {
  return passes(() => assertCanReturnOrgList({ retreat, orgListStatus, note: 'x' }))
}

/** R31: a room goes to an approved or official registration until the retreat is finished. */
export function canSetRoom(
  retreatStatus: Retreat['status'],
  registration: Pick<RetreatRegistration, 'status' | 'participation'>,
): boolean {
  return passes(() =>
    assertCanSetRoom({
      retreat: { status: retreatStatus },
      registrationStatus: registration.status,
      participation: registration.participation,
    }),
  )
}

export function canFinalizeHePhai(
  retreat: Pick<Retreat, 'type' | 'status'>,
  acceptedListCount: number,
): boolean {
  return passes(() => assertCanFinalizeHePhai({ retreat, acceptedListCount }))
}

export function canFinalizeGiaoDoan(
  retreat: Pick<Retreat, 'type' | 'status'>,
  pendingCount: number,
): boolean {
  return passes(() => assertCanFinalizeGiaoDoan({ retreat, hasPending: pendingCount > 0 }))
}
