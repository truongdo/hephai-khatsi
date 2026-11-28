import type { MemberRetreatHistory } from '#/domain/memberRetreatHistory'
import type { Retreat } from '#/domain/retreat'
import type { FinishPreviewResult, FinishSummary } from '#/domain/retreatFinish'
import type { RetreatReportMeta, RetreatReportSummary } from '#/domain/retreatReport'
import { d1RetreatFinishRepo } from '#/repositories/d1/retreatFinishRepo'

export type { FinishPreviewResult, FinishSummary }

export type RetreatReportRowsResult = {
  meta: RetreatReportMeta
  summary: RetreatReportSummary
}

export type RetreatFinishStore = {
  preview: (input: { retreatId: string }) => Promise<FinishPreviewResult>
  finish: (input: { retreatId: string }) => Promise<{ retreat: Retreat }>
  summary: (input: { retreatId: string }) => Promise<FinishSummary>
  reportRows: (input: { retreatId: string }) => Promise<RetreatReportRowsResult>
  historyByMember: (input: { memberId: string }) => Promise<{ items: MemberRetreatHistory[] }>
}

export const retreatFinishRepo: RetreatFinishStore = d1RetreatFinishRepo
