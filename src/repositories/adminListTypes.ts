import type { Retreat, RetreatLoai, RetreatStatus, RetreatType } from '#/domain/retreat'
import type { Member, RecordStatus, SanghaType, Temple } from '#/domain/types'

export type AdminSortDir = 'asc' | 'desc'

export type TempleAdminSortBy = 'listCityName' | 'orgUnitName' | 'updatedAt'
export type MemberAdminSortBy =
  | 'giaoPhamHePhaiRankOrder'
  | 'orgUnitName'
  | 'status'
  | 'updatedAt'

export type AdminListPage<T> = {
  items: T[]
  nextCursor: string | null
}

export type ListTemplesAdminInput = {
  orgUnitId?: string
  status?: RecordStatus
  limit?: number
  cursor?: string
  sortBy?: TempleAdminSortBy
  sortDir?: AdminSortDir
}

export type ListRetreatsAdminInput = {
  orgUnitId?: string
  /** Cấp tổ chức filter (5.1). */
  type?: RetreatType
  loai?: RetreatLoai
  status?: RetreatStatus
  limit?: number
  cursor?: string
}

/** List row for admin retreats (5.1): counts in one request. */
export type RetreatAdminListItem = Retreat & {
  registrationCount: number
  /** Giáo đoàn viewer's own count on a hệ phái retreat. */
  myOrgRegistrationCount?: number
}

export type ListMembersAdminInput = {
  orgUnitId?: string
  sanghaType: SanghaType
  status?: RecordStatus
  limit?: number
  cursor?: string
  sortBy?: MemberAdminSortBy
  sortDir?: AdminSortDir
}

export type ListMembersExportInput = {
  orgUnitId?: string
  sanghaType: SanghaType
  status?: RecordStatus
}

export type ListMembersByHaLapTabInput = {
  orgUnitId?: string
  sanghaType: SanghaType
  haLapTabRank: string
  status?: RecordStatus
  limit?: number
  cursor?: string
}

export type CountMembersByHaLapTabInput = {
  orgUnitId?: string
  sanghaType: SanghaType
  haLapTabRank: string
  status?: RecordStatus
}

export type ListTemplesExportInput = {
  orgUnitId?: string
  status?: RecordStatus
}

export type TempleListResult = AdminListPage<Temple>
export type MemberListResult = AdminListPage<Member>
