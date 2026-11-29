import type { Retreat, RetreatStatus, RetreatType, RetreatWritableFields } from '#/domain/retreat'
import type { RetreatSession } from '#/domain/retreatSession'
import type {
  AdminListPage,
  ListRetreatsAdminInput,
  RetreatAdminListItem,
} from '#/repositories/adminListTypes'
import { d1RetreatRepo } from '#/repositories/d1/retreatRepo'

export type CreateRetreatInput = {
  type: RetreatType
  /** Required for `giao_doan`; must be null/omitted for `he_phai`. */
  orgUnitId?: string | null
  createdBy: string
  fields: RetreatWritableFields
}

export type RetreatStaffMember = {
  email: string
  addedBy: string
  addedAt: string
}

export type SaveRetreatSessionsInput = {
  retreatId: string
  sessions: Array<Omit<RetreatSession, 'retreatId'>>
}

export type RetreatStore = {
  create(input: CreateRetreatInput): Promise<Retreat>
  update(id: string, fields: RetreatWritableFields): Promise<Retreat>
  setStatus(id: string, status: RetreatStatus): Promise<Retreat>
  getById(id: string): Promise<Retreat | null>
  list(input: ListRetreatsAdminInput): Promise<AdminListPage<RetreatAdminListItem>>
  delete(id: string): Promise<void>
  deleteMany(ids: string[]): Promise<void>
  listSessions(retreatId: string): Promise<RetreatSession[]>
  saveSessions(input: SaveRetreatSessionsInput): Promise<RetreatSession[]>
  listStaff(retreatId: string): Promise<RetreatStaffMember[]>
  addStaff(retreatId: string, email: string): Promise<RetreatStaffMember>
  removeStaff(retreatId: string, email: string): Promise<{ ok: true }>
}

export const retreatRepo: RetreatStore = d1RetreatRepo
