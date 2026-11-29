import type { MemberRegistrationDisplayStatus } from '#/domain/memberRegistrationDisplay'
import type { Retreat } from '#/domain/retreat'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import { d1PublicRetreatRepo } from '#/repositories/d1/publicRetreatRepo'

// Shapes mirror src/worker/dataApi/handlers/publicRetreats.ts (the client does
// not import from the Worker).

export type PublicOpenRetreatItem = {
  id: string
  name: string
  type: Retreat['type']
  orgUnitId: string | null
  loai: Retreat['loai']
  diaDiem: string
  thoiGianBatDau: string
  thoiGianKetThuc: string
  dangKyDongLuc: string
  startDate: string | null
}

export type MyRetreatListItem = {
  registration: RetreatRegistration
  retreat: Pick<
    Retreat,
    'id' | 'name' | 'type' | 'orgUnitId' | 'diaDiem' | 'thoiGianBatDau' | 'thoiGianKetThuc' | 'status'
  >
  displayStatus: MemberRegistrationDisplayStatus
  certificateNumber: string | null
}

export type MemberSessionStartOutcome = 'found' | 'not_found'

export type MemberSessionVerifyInput = {
  phone: string
  cccd: string
  ngaySinh: string
}

export type MemberSessionGrant = {
  sessionToken: string
  expiresAt: string
  memberId: string
}

export type PublicRetreatStore = {
  listOpen(): Promise<PublicOpenRetreatItem[]>
  getById(id: string): Promise<Retreat | null>
  startSession(phone: string): Promise<MemberSessionStartOutcome>
  verifySession(input: MemberSessionVerifyInput): Promise<MemberSessionGrant>
  endSession(sessionToken: string): Promise<void>
  listMine(sessionToken: string): Promise<MyRetreatListItem[]>
  register(input: {
    sessionToken: string
    retreatId: string
    extraAnswers: RetreatRegistration['extraAnswers']
  }): Promise<RetreatRegistration>
  cancel(input: { sessionToken: string; registrationId: string }): Promise<RetreatRegistration>
}

export const publicRetreatRepo: PublicRetreatStore = d1PublicRetreatRepo
