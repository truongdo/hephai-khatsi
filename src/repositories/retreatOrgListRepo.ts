import type { RetreatAction } from '#/domain/retreatAction'
import type { OrgListStatus, RetreatOrgList } from '#/domain/retreatOrgList'
import type { Retreat } from '#/domain/retreat'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type { SanghaType } from '#/domain/types'
import { d1RetreatOrgListRepo } from '#/repositories/d1/retreatOrgListRepo'

/** One Giáo đoàn row on the Tổng hợp table (and the Đăng ký strip). */
export type OrgListSummaryItem = {
  orgUnit: { id: string; name: string; sortOrder: number }
  /** Null when no row yet → effective status `chua_gui`. */
  list: RetreatOrgList | null
  /** Non-cancelled registrations of this org unit. */
  registrationCount: number
  /** Live count of approved registrations. */
  approvedCount: number
  pendingCount: number
}

export type AcceptedAttendeeMember = {
  id: string
  phapDanh: string | null
  theDanh: string | null
  sanghaType: SanghaType
  giaoPhamHePhaiRank: string | null
  thoGioiTyKheoYear: number | null
  haLap: number | null
}

/** Approved registration of an accepted org list (Tổng hợp combined list). */
export type AcceptedAttendee = {
  registration: Pick<
    RetreatRegistration,
    'id' | 'room' | 'status' | 'participation' | 'orgUnitId' | 'updatedAt'
  >
  member: AcceptedAttendeeMember
  orgUnit: { id: string; name: string; sortOrder: number }
}

export type ListOrgListsResult = {
  items: OrgListSummaryItem[]
  /** Orgs with registrations whose list is not `da_nhan` (finalize confirmation). */
  notAcceptedOrgUnits: Array<{ id: string; name: string; status: OrgListStatus }>
  acceptedListCount: number
  /** Present when `includeAccepted` was true (first page / next pages via cursor). */
  accepted: { items: AcceptedAttendee[]; nextCursor: string | null } | null
}

export type FinalizeResult = {
  retreat: Retreat
  officialCount: number
  notOfficialCount: number
}

export type ListRetreatActionsResult = {
  items: RetreatAction[]
  nextCursor: string | null
}

export type RetreatOrgListStore = {
  list: (input: {
    retreatId: string
    includeAccepted?: boolean
    cursor?: string
    limit?: number
  }) => Promise<ListOrgListsResult>
  send: (input: { retreatId: string; orgUnitId: string }) => Promise<RetreatOrgList>
  accept: (input: { retreatId: string; orgUnitId: string }) => Promise<RetreatOrgList>
  returnList: (input: {
    retreatId: string
    orgUnitId: string
    note: string
  }) => Promise<RetreatOrgList>
  finalize: (input: { retreatId: string }) => Promise<FinalizeResult>
  setRoom: (input: { id: string; room: string | null }) => Promise<RetreatRegistration>
  listActions: (input: {
    retreatId: string
    cursor?: string
    limit?: number
  }) => Promise<ListRetreatActionsResult>
}

export const retreatOrgListRepo: RetreatOrgListStore = d1RetreatOrgListRepo
