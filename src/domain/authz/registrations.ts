import type { Retreat } from '#/domain/retreat'
import {
  retreatRegistrationId,
  type RetreatRegistration,
} from '#/domain/retreatRegistration'
import type { Member } from '#/domain/types'
import {
  canWriteDirectory,
  directoryOrgOk,
  isHePhaiScope,
  type Caller,
} from './caller'
import { changedOnly, isString, unchanged } from './docDiff'

// match /retreatRegistrations/{id}: get by id is public (duplicate check
// before a self registration); list goes through `canListDirectory`; never
// deleted (a registration is cancelled instead).

const REVIEW_FIELDS = ['status', 'approvedBy', 'approvedAt', 'rejectionReason', 'updatedAt']
const IMMUTABLE_FIELDS = [
  'retreatId',
  'memberId',
  'orgUnitId',
  'registeredVia',
  'registeredBy',
  'extraAnswers',
  'participation',
  'room',
  'qrToken',
  'withdrawReason',
  'cancelledBy',
  'cancelledAt',
  'createdAt',
]

function idOk(registration: RetreatRegistration): boolean {
  return registration.id === retreatRegistrationId(registration.retreatId, registration.memberId)
}

function isCreateShape(registration: RetreatRegistration): boolean {
  return (
    registration.status === 'pending' &&
    registration.approvedBy == null &&
    registration.approvedAt == null &&
    registration.rejectionReason == null &&
    registration.participation == null &&
    registration.room == null &&
    registration.qrToken == null &&
    registration.withdrawReason == null &&
    registration.cancelledBy == null &&
    registration.cancelledAt == null &&
    idOk(registration)
  )
}

/**
 * Acting on one org unit's part of a retreat (6.11): proxy register, review,
 * cancel, send the list, set rooms, export, withdraw, view its stats. The
 * hệ phái scope acts on any part; a giáo đoàn admin only on their own org
 * unit's part, of a hệ phái retreat or of their own giáo đoàn retreat.
 */
export function canActOnOrgPart(
  caller: Caller,
  retreat: Pick<Retreat, 'type' | 'orgUnitId'>,
  orgUnitId: string,
): boolean {
  if (!canWriteDirectory(caller)) return false
  if (isHePhaiScope(caller)) return true
  if (!directoryOrgOk(caller, orgUnitId)) return false
  return retreat.type === 'he_phai' || retreat.orgUnitId === orgUnitId
}

/** Whether the retreat is open to members of this org unit (R10, R11). */
function memberInRetreatScope(
  retreat: Pick<Retreat, 'type' | 'orgUnitId' | 'participatingOrgUnitIds'>,
  member: Pick<Member, 'orgUnitId'>,
): boolean {
  if (retreat.type === 'giao_doan') return member.orgUnitId === retreat.orgUnitId
  const allowed = retreat.participatingOrgUnitIds
  return allowed === 'all' || allowed.includes(member.orgUnitId)
}

/** Registering a member on their behalf: their org part, in the retreat's scope, proxy allowed. */
export function canProxyRegister(
  caller: Caller,
  retreat: Pick<
    Retreat,
    'type' | 'orgUnitId' | 'participatingOrgUnitIds' | 'quyenDangKy'
  >,
  member: Pick<Member, 'orgUnitId'>,
): boolean {
  return (
    retreat.quyenDangKy !== 'tu_dang_ky' &&
    memberInRetreatScope(retreat, member) &&
    canActOnOrgPart(caller, retreat, member.orgUnitId)
  )
}

/**
 * Self registration: anyone, including signed-in staff on the public /r form.
 * Proxy registration: directory writers of the registration's org unit.
 */
export function canCreateRegistration(
  caller: Caller,
  registration: RetreatRegistration,
): boolean {
  if (!isCreateShape(registration)) return false
  if (registration.registeredVia === 'self') return registration.registeredBy == null
  return (
    caller !== null &&
    canWriteDirectory(caller) &&
    directoryOrgOk(caller, registration.orgUnitId) &&
    registration.registeredVia === 'proxy' &&
    registration.registeredBy === caller.uid
  )
}

/**
 * A review sets the status to pending (reset: no reviewer, no reason), approved
 * (reviewer, no reason) or rejected (reviewer, optional non-empty reason).
 */
function isValidReview(caller: Caller, before: RetreatRegistration, after: RetreatRegistration): boolean {
  if (before.status === 'cancelled' || caller === null) return false
  if (!isString(after.updatedAt)) return false
  if (after.status === 'pending') {
    return after.approvedBy == null && after.approvedAt == null && after.rejectionReason == null
  }
  if (after.approvedBy !== caller.uid || !isString(after.approvedAt)) return false
  if (after.status === 'approved') return after.rejectionReason == null
  return (
    after.status === 'rejected' &&
    (after.rejectionReason == null ||
      (isString(after.rejectionReason) && after.rejectionReason.length > 0))
  )
}

/**
 * The only update is a review (R15): approve, reject or reset to pending, in
 * either direction, by someone acting on the registration's org part. The
 * org list lock (sent / accepted) is checked by the handler.
 */
export function canReviewRegistration(
  caller: Caller,
  retreat: Pick<Retreat, 'type' | 'orgUnitId'>,
  before: RetreatRegistration,
  after: RetreatRegistration,
): boolean {
  return (
    canActOnOrgPart(caller, retreat, before.orgUnitId) &&
    changedOnly(before, after, REVIEW_FIELDS) &&
    unchanged(before, after, IMMUTABLE_FIELDS) &&
    idOk(after) &&
    isValidReview(caller, before, after)
  )
}
