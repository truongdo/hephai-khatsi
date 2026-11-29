import type { Retreat } from '#/domain/retreat'
import type { Caller } from './caller'
import { canManageRetreat } from './retreats'

/**
 * Taking attendance (R36, AC30): any signed-in user whose email the organizer
 * listed as staff of this retreat; a role claim is neither needed nor enough.
 * `staffEmails` is already this retreat's staff list.
 */
export function canRecordAttendance(
  caller: Caller,
  _retreat: Pick<Retreat, 'id'>,
  staffEmails: readonly string[],
): boolean {
  const email = caller?.email?.toLowerCase()
  if (!email) return false
  return staffEmails.some((staffEmail) => staffEmail.toLowerCase() === email)
}

/** Correcting recorded attendance is an organizer operation. */
export function canEditAttendance(
  caller: Caller,
  retreat: Pick<Retreat, 'type' | 'orgUnitId'>,
): boolean {
  return canManageRetreat(caller, retreat)
}
