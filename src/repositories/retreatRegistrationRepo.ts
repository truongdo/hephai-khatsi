import type { EligibilityWarning } from '#/domain/retreatEligibility'
import type {
  RegistrationStatus,
  RetreatRegistration,
} from '#/domain/retreatRegistration'
import type { SanghaType } from '#/domain/types'
import { d1RetreatRegistrationRepo } from '#/repositories/d1/retreatRegistrationRepo'

// Shapes of /api/data/registrations/* (src/worker/dataApi/handlers/registrations.ts),
// declared here so the UI never imports a Worker path.

/** Statuses a review can set; a cancelled registration is not listed or reviewable. */
export type RegistrationReviewStatus = Exclude<RegistrationStatus, 'cancelled'>

export type RegistrationAnswers = RetreatRegistration['extraAnswers']

export type RegistrationListSort =
  | 'phapDanh'
  | 'theDanh'
  | 'dienThoai'
  | 'orgUnit'
  | 'giaoPham'
  | 'thoGioiTyKheo'
  | 'haLap'
  | 'status'
  | 'createdAt'

export type ListRegistrationsInput = {
  retreatId: string
  orgUnitId?: string
  status?: RegistrationReviewStatus
  warningsOnly?: boolean
  q?: string
  sort?: RegistrationListSort
  sortDir?: 'asc' | 'desc'
  limit?: number
  cursor?: string
}

export type RegistrationListMember = {
  id: string
  phapDanh: string | null
  theDanh: string | null
  dienThoai: string | null
  sanghaType: SanghaType
  giaoPhamHePhaiRank: string | null
  thoGioiTyKheoYear: number | null
  haLap: number | null
}

export type RegistrationListItem = {
  registration: RetreatRegistration
  member: RegistrationListMember
  orgUnit: { id: string; name: string; sortOrder: number }
  warnings: EligibilityWarning[]
}

/** Counts of the retreat (and org unit filter), ignoring status / search / warning filters. */
export type RegistrationStats = {
  total: number
  pending: number
  approved: number
  rejected: number
}

export type RegistrationListResult = {
  items: RegistrationListItem[]
  nextCursor: string | null
  /** Present on the first page only (null when paging with a cursor). */
  stats: RegistrationStats | null
}

export type RegistrationMemberHit = RegistrationListMember & {
  orgUnitId: string
  orgUnitName: string | null
  /** The member's registration in this retreat, null when none (or cancelled). */
  registrationStatus: RegistrationReviewStatus | null
}

export type SearchRegistrationMembersInput = {
  retreatId: string
  /** At least two characters. */
  q: string
  orgUnitId?: string
  limit?: number
}

export type ProxyRegistrationInput = {
  retreatId: string
  memberId: string
  extraAnswers: RegistrationAnswers
}

export type ReviewRegistrationsInput = {
  ids: string[]
  status: RegistrationReviewStatus
  rejectionReason?: string | null
}

export type RetreatRegistrationStore = {
  /** Staff proxy registration; the Worker sets the org unit, status and `registeredBy`. */
  create(input: ProxyRegistrationInput): Promise<RetreatRegistration>
  getById(id: string): Promise<RetreatRegistration | null>
  list(input: ListRegistrationsInput): Promise<RegistrationListResult>
  /** Approve, reject or reset to pending; returns the updated registrations in `ids` order. */
  review(input: ReviewRegistrationsInput): Promise<RetreatRegistration[]>
  cancel(id: string): Promise<RetreatRegistration>
  searchMembers(
    input: SearchRegistrationMembersInput,
  ): Promise<{ items: RegistrationMemberHit[] }>
}

export const retreatRegistrationRepo: RetreatRegistrationStore = d1RetreatRegistrationRepo
