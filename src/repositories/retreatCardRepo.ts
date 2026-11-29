import type { RetreatCardAttendee, RetreatCardListMeta } from '#/domain/retreatCard'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import { d1RetreatCardRepo } from '#/repositories/d1/retreatCardRepo'

export type RetreatCardListResult = {
  retreat: RetreatCardListMeta
  items: RetreatCardAttendee[]
}

export type MyRetreatCardResult = {
  retreat: RetreatCardListMeta
  card: RetreatCardAttendee
}

export type RetreatCardStore = {
  list: (input: {
    retreatId: string
    orgUnitId?: string
    registrationIds?: string[]
  }) => Promise<RetreatCardListResult>
  reissueQr: (input: { id: string }) => Promise<RetreatCardAttendee>
  withdraw: (input: { id: string; reason: string }) => Promise<RetreatRegistration>
  myCard: (input: {
    sessionToken: string
    registrationId: string
  }) => Promise<MyRetreatCardResult>
}

export const retreatCardRepo: RetreatCardStore = d1RetreatCardRepo
