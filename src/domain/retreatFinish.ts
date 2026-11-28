/**
 * R43–R46 / R49: pure finish computation (rates, history, certificates,
 * completed / not_passed). The Worker persists the result in one batch.
 */
import { certificateNumber } from './retreatCertificateNumber'
import { isoToGmt7Date } from './gmt7Date'
import { DomainError } from './errors'
import type { RetreatStatus } from './retreat'
import type { RegistrationParticipation } from './retreatRegistration'

/** Official attendees still on the list (withdrawn never finish). */
const COUNTED = new Set<RegistrationParticipation>(['official', 'completed', 'not_passed'])

export type FinishSessionInput = {
  id: string
  /** Past or current relative to finish time (R44 drops future ones). */
  elapsed: boolean
}

export type FinishRegistrationInput = {
  registrationId: string
  memberId: string
  orgUnitId: string
  participation: RegistrationParticipation | null
  /** Display fields for history / certificate snapshot (no SĐT / CCCD / ngày sinh). */
  phapDanh: string | null
  theDanh: string | null
  sanghaType: string | null
  giaoPhamHePhaiRank: string | null
  orgUnitName: string
  /** Stable order for certificate sequence (R24 order already applied by caller). */
  sortIndex: number
}

export type FinishAttendanceInput = {
  registrationId: string
  sessionId: string
  present: boolean
}

export type FinishCertificateConfig = {
  enabled: boolean
  minRatePct: number
  signerName: string
  signatureImagePath: string | null
  sealImagePath: string | null
}

export type FinishRetreatMeta = {
  id: string
  name: string
  type: string
  loai: string
  code: string
  startDate: string | null
  endDate: string | null
  diaDiem: string
}

export type FinishPersonOutcome = {
  registrationId: string
  memberId: string
  orgUnitId: string
  orgUnitName: string
  phapDanh: string | null
  theDanh: string | null
  sanghaType: string | null
  giaoPhamHePhaiRank: string | null
  presentCount: number
  elapsedSessionCount: number
  rate: number | null
  /** R45: present ≥ 1, or every official when the retreat has no sessions. */
  writeHistory: boolean
  participation: 'completed' | 'not_passed'
  /** Unique number when a certificate is issued; null otherwise. */
  certificateNumber: string | null
  certificateData: Record<string, unknown> | null
}

export type FinishPreview = {
  futureSessionCount: number
  elapsedSessionCount: number
  historyCount: number
  passedCount: number
  notPassedCount: number
  certificateCount: number
}

export type FinishComputation = {
  preview: FinishPreview
  outcomes: FinishPersonOutcome[]
}

/** `retreats/finish-preview` response. */
export type FinishPreviewResult = {
  preview: FinishPreview
}

/** One org row on the Kết thúc tab / report. */
export type FinishSummaryOrgRow = {
  orgUnitId: string
  orgUnitName: string
  orgUnitSortOrder: number
  registeredCount: number
  approvedCount: number
  officialCount: number
  presentCount: number
  passedCount: number
  certificateCount: number
  averageRate: number | null
}

/** One session row on the Kết thúc tab / report. */
export type FinishSummarySessionRow = {
  sessionId: string
  date: string
  buoi: string
  startTime: string
  endTime: string
  noiDung: string
  presentCount: number
  officialCount: number
  rate: number | null
}

/** One member row on the Kết thúc tab / report. */
export type FinishSummaryMemberRow = {
  registrationId: string
  orgUnitName: string
  phapDanh: string | null
  theDanh: string | null
  participation: RegistrationParticipation | null
  presentBySession: Record<string, boolean>
  presentCount: number
  elapsedSessionCount: number
  rate: number | null
  certificateNumber: string | null
}

/** `retreats/finish-summary` — numbers shared with the Excel report (AC40). */
export type FinishSummary = {
  retreat: {
    id: string
    name: string
    type: string
    loai: string
    code: string
    diaDiem: string
    startDate: string | null
    endDate: string | null
    status: RetreatStatus
    certificate: { enabled: boolean; minRatePct: number }
  }
  registeredCount: number
  approvedCount: number
  officialCount: number
  presentCount: number
  passedCount: number
  certificateCount: number
  averageRate: number | null
  orgs: FinishSummaryOrgRow[]
  sessions: FinishSummarySessionRow[]
  members: FinishSummaryMemberRow[]
}

/** R49 / AC38: every write against a finished retreat fails. */
export function assertRetreatNotFinished(status: RetreatStatus): void {
  if (status === 'finished') {
    throw new DomainError('INVALID_STATUS', 'Retreat is finished')
  }
}

/** Finish is only allowed from finalized (R43). */
export function assertCanFinishRetreat(status: RetreatStatus): void {
  if (status !== 'finalized') {
    throw new DomainError('INVALID_STATUS', 'Retreat can only be finished when finalized')
  }
}

/** Year segment of `KT-<year>-…` (retreat start date, else finish day GMT+7). */
export function retreatCertificateYear(startDate: string | null, nowIso: string): number {
  if (startDate && /^\d{4}/.test(startDate)) return Number(startDate.slice(0, 4))
  const today = isoToGmt7Date(nowIso)
  if (today && /^\d{4}/.test(today)) return Number(today.slice(0, 4))
  return new Date(nowIso).getUTCFullYear()
}

function rateOf(presentCount: number, elapsedCount: number): number | null {
  if (elapsedCount === 0) return null
  return presentCount / elapsedCount
}

function meetsThreshold(rate: number | null, minRatePct: number): boolean {
  if (rate === null) return false
  return rate * 100 >= minRatePct
}

/**
 * Compute finish outcomes for official (non-withdrawn) people.
 * Callers must pass registrations already sorted for certificate sequence.
 */
export function computeFinishOutcomes(input: {
  sessions: readonly FinishSessionInput[]
  registrations: readonly FinishRegistrationInput[]
  attendance: readonly FinishAttendanceInput[]
  certificate: FinishCertificateConfig
  retreat: FinishRetreatMeta
  nowIso: string
}): FinishComputation {
  const elapsed = input.sessions.filter((s) => s.elapsed)
  const futureSessionCount = input.sessions.length - elapsed.length
  const noSchedule = input.sessions.length === 0
  const year = retreatCertificateYear(input.retreat.startDate, input.nowIso)

  const presentByReg = new Map<string, Set<string>>()
  for (const row of input.attendance) {
    if (!row.present) continue
    let set = presentByReg.get(row.registrationId)
    if (!set) {
      set = new Set()
      presentByReg.set(row.registrationId, set)
    }
    set.add(row.sessionId)
  }

  const counted = input.registrations
    .filter((r) => r.participation != null && COUNTED.has(r.participation))
    .slice()
    .sort((a, b) => a.sortIndex - b.sortIndex || a.registrationId.localeCompare(b.registrationId))

  let certSeq = 0
  const outcomes: FinishPersonOutcome[] = counted.map((reg) => {
    const presentSet = presentByReg.get(reg.registrationId)
    const presentCount = elapsed.filter((s) => presentSet?.has(s.id)).length
    const rate = rateOf(presentCount, elapsed.length)
    // No session schedule: everyone official completes; rate stays null (R45).
    const passed = noSchedule ? true : meetsThreshold(rate, input.certificate.minRatePct)
    const writeHistory = noSchedule || presentCount >= 1
    const issueCert =
      input.certificate.enabled && !noSchedule && meetsThreshold(rate, input.certificate.minRatePct)

    let number: string | null = null
    let certificateData: Record<string, unknown> | null = null
    if (issueCert) {
      certSeq += 1
      number = certificateNumber(year, input.retreat.code, certSeq)
      certificateData = {
        retreatId: input.retreat.id,
        retreatName: input.retreat.name,
        retreatType: input.retreat.type,
        retreatLoai: input.retreat.loai,
        retreatCode: input.retreat.code,
        startDate: input.retreat.startDate,
        endDate: input.retreat.endDate,
        diaDiem: input.retreat.diaDiem,
        phapDanh: reg.phapDanh,
        theDanh: reg.theDanh,
        sanghaType: reg.sanghaType,
        giaoPhamHePhaiRank: reg.giaoPhamHePhaiRank,
        orgUnitName: reg.orgUnitName,
        rate,
        minRatePct: input.certificate.minRatePct,
        signerName: input.certificate.signerName,
        signatureImagePath: input.certificate.signatureImagePath,
        sealImagePath: input.certificate.sealImagePath,
        certificateNumber: number,
      }
    }

    return {
      registrationId: reg.registrationId,
      memberId: reg.memberId,
      orgUnitId: reg.orgUnitId,
      orgUnitName: reg.orgUnitName,
      phapDanh: reg.phapDanh,
      theDanh: reg.theDanh,
      sanghaType: reg.sanghaType,
      giaoPhamHePhaiRank: reg.giaoPhamHePhaiRank,
      presentCount,
      elapsedSessionCount: elapsed.length,
      rate,
      writeHistory,
      participation: passed ? 'completed' : 'not_passed',
      certificateNumber: number,
      certificateData,
    }
  })

  const history = outcomes.filter((o) => o.writeHistory)
  return {
    preview: {
      futureSessionCount,
      elapsedSessionCount: elapsed.length,
      historyCount: history.length,
      passedCount: outcomes.filter((o) => o.participation === 'completed').length,
      notPassedCount: outcomes.filter((o) => o.participation === 'not_passed').length,
      certificateCount: outcomes.filter((o) => o.certificateNumber != null).length,
    },
    outcomes,
  }
}
