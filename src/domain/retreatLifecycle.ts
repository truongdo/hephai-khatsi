import { isoToGmt7Date } from './gmt7Date'
import type { Retreat, RetreatStatus } from './retreat'

/** Allowed status transitions (section 4). No step back after finalize. */
export const STATUS_TRANSITIONS: ReadonlyArray<[RetreatStatus, RetreatStatus]> = [
  ['draft', 'open'],
  ['open', 'closed'],
  ['closed', 'open'],
  ['closed', 'finalized'],
  ['finalized', 'finished'],
]

export function isValidStatusTransition(from: RetreatStatus, to: RetreatStatus): boolean {
  return STATUS_TRANSITIONS.some(([a, b]) => a === from && b === to)
}

/**
 * Display status for the detail step bar. A finalized retreat whose dates
 * include today (GMT+7 YYYY-MM-DD) shows as `ongoing` (section 4).
 */
export function retreatDisplayStatus(
  retreat: Pick<Retreat, 'status' | 'thoiGianBatDau' | 'thoiGianKetThuc'>,
  todayGmt7: string,
): RetreatStatus | 'ongoing' {
  if (retreat.status !== 'finalized') return retreat.status
  const start = isoToGmt7Date(retreat.thoiGianBatDau)
  const end = isoToGmt7Date(retreat.thoiGianKetThuc)
  if (!start || !end) return 'finalized'
  if (todayGmt7 >= start && todayGmt7 <= end) return 'ongoing'
  return 'finalized'
}

export type EditableRetreatFieldGroup =
  | 'all'
  | 'extraFieldsLimited'
  | 'finalizedSubset'
  | 'none'

/**
 * Which form groups may be edited at a given status (R5).
 * - draft/open/closed: all fields; extra-field keys/kinds that already have
 *   answers must not be removed or change kind (enforced by callers).
 * - finalized: only địa điểm, nội dung, future sessions, staff, certificate.
 * - finished: view only.
 */
export function editableRetreatFields(status: RetreatStatus): EditableRetreatFieldGroup {
  switch (status) {
    case 'draft':
    case 'open':
    case 'closed':
      return 'all'
    case 'finalized':
      return 'finalizedSubset'
    case 'finished':
      return 'none'
  }
}
