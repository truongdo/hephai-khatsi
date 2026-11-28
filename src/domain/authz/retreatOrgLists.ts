import type { Retreat } from '#/domain/retreat'
import { canWriteDirectory, isHePhaiScope, type Caller } from './caller'

/**
 * Accepting, returning or finalizing the org lists of a hệ phái retreat: the
 * hệ phái scope only. A giáo đoàn retreat has no org lists to decide; its
 * organizer finalizes through `canManageRetreat`.
 */
export function canDecideOrgList(caller: Caller, retreat: Pick<Retreat, 'type'>): boolean {
  return retreat.type === 'he_phai' && canWriteDirectory(caller) && isHePhaiScope(caller)
}
