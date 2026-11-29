import type { Retreat } from '#/domain/retreat'
import { isValidStatusTransition } from '#/domain/retreatLifecycle'
import {
  canWriteDirectory,
  directoryOrgOk,
  isHePhaiScope,
  type Caller,
} from './caller'
import { changedOnly, isString, unchanged } from './docDiff'

// match /retreats/{id}: get by id is public; list goes through
// `canListRetreats`. The organizer of a retreat is the hệ phái scope for a
// hệ phái retreat and the owning giáo đoàn (plus the hệ phái scope) for a
// giáo đoàn one; a giáo đoàn admin only views hệ phái retreats.

const IMMUTABLE_FIELDS = ['type', 'orgUnitId', 'code', 'createdBy', 'createdAt']

/** R5: once finalized only these may still change. */
const FINALIZED_EDITABLE_FIELDS = ['diaDiem', 'noiDung', 'certificate', 'updatedAt']

/** The org unit a retreat's organizer must match: null for hệ phái. */
function organizerOrgOk(caller: Caller, retreat: Pick<Retreat, 'type' | 'orgUnitId'>): boolean {
  if (retreat.type === 'he_phai') return isHePhaiScope(caller)
  return directoryOrgOk(caller, retreat.orgUnitId)
}

/** Hệ phái scope sees everything; a giáo đoàn admin sees own retreats and every hệ phái one. */
export function canViewRetreat(caller: Caller, retreat: Pick<Retreat, 'type' | 'orgUnitId'>): boolean {
  if (!canWriteDirectory(caller)) return false
  return retreat.type === 'he_phai' || directoryOrgOk(caller, retreat.orgUnitId)
}

/**
 * Organizer operations: edit, open / close, delete a draft, sessions, staff,
 * finalize a giáo đoàn retreat, finish (R2, R43).
 */
export function canManageRetreat(caller: Caller, retreat: Pick<Retreat, 'type' | 'orgUnitId'>): boolean {
  return canWriteDirectory(caller) && organizerOrgOk(caller, retreat)
}

/**
 * List queries on retreats: directory writers only. A giáo đoàn admin lists
 * either the hệ phái retreats (`type: 'he_phai'`) or their own org unit, in
 * which case the result also holds every hệ phái retreat (like
 * `canViewRetreat`).
 */
export function canListRetreats(
  caller: Caller,
  filter: { orgUnitId: string | null; type?: Retreat['type'] },
): boolean {
  if (!canWriteDirectory(caller)) return false
  if (isHePhaiScope(caller)) return true
  if (filter.type === 'he_phai') return filter.orgUnitId === null
  return filter.orgUnitId !== null && directoryOrgOk(caller, filter.orgUnitId)
}

/** Only a draft stamped with the caller's uid, owned by the creator's own scope (AC1). */
export function canCreateRetreat(caller: Caller, retreat: Retreat): boolean {
  if (caller === null || !canWriteDirectory(caller)) return false
  if (retreat.status !== 'draft' || retreat.createdBy !== caller.uid) return false
  if (retreat.type === 'he_phai') return retreat.orgUnitId === null && isHePhaiScope(caller)
  return isString(retreat.orgUnitId) && directoryOrgOk(caller, retreat.orgUnitId)
}

/** The extra fields a status change may touch besides `status` and `updatedAt`. */
function statusChangeFields(after: Retreat): string[] {
  if (after.status === 'finalized') return ['status', 'updatedAt', 'finalizedAt']
  if (after.status === 'finished') return ['status', 'updatedAt', 'finishedAt']
  return ['status', 'updatedAt']
}

function isValidStatusChange(before: Retreat, after: Retreat): boolean {
  if (!isValidStatusTransition(before.status, after.status)) return false
  if (!changedOnly(before, after, statusChangeFields(after))) return false
  if (after.status === 'finalized') return isString(after.finalizedAt)
  if (after.status === 'finished') return isString(after.finishedAt)
  return true
}

/**
 * Edits keep the status (and honour R5: a finished retreat is read-only, a
 * finalized one only takes the subset above); a status change touches nothing
 * but `updatedAt` and its own timestamp.
 */
export function canUpdateRetreat(caller: Caller, before: Retreat, after: Retreat): boolean {
  if (!canManageRetreat(caller, before)) return false
  if (!unchanged(before, after, IMMUTABLE_FIELDS)) return false
  if (before.status !== after.status) return isValidStatusChange(before, after)
  if (!unchanged(before, after, ['finalizedAt', 'finishedAt'])) return false
  if (before.status === 'finished') return false
  if (before.status === 'finalized') return changedOnly(before, after, FINALIZED_EDITABLE_FIELDS)
  return true
}

export function canDeleteRetreat(caller: Caller, before: Retreat): boolean {
  return canManageRetreat(caller, before) && before.status === 'draft'
}
