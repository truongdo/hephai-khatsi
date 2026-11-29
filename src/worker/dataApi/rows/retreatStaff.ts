import type { RetreatStaffMember } from '#/repositories/retreatRepo'

export type RetreatStaffRow = {
  retreat_id: string
  /** Lowercased; (retreat_id, email) is the primary key. */
  email: string
  added_by: string
  added_at: string
}

export function retreatStaffFromRow(row: RetreatStaffRow): RetreatStaffMember {
  return { email: row.email, addedBy: row.added_by, addedAt: row.added_at }
}
