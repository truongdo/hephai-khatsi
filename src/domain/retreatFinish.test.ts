import { describe, expect, it } from 'vitest'
import {
  assertCanFinishRetreat,
  assertRetreatNotFinished,
  computeFinishOutcomes,
  retreatCertificateYear,
  type FinishAttendanceInput,
  type FinishCertificateConfig,
  type FinishRegistrationInput,
  type FinishRetreatMeta,
  type FinishSessionInput,
} from './retreatFinish'
import { DomainError } from './errors'

const retreat: FinishRetreatMeta = {
  id: 'r1',
  name: 'Khoa A',
  type: 'he_phai',
  loai: 'khac',
  code: 'abc1',
  startDate: '2026-07-01',
  endDate: '2026-07-05',
  diaDiem: 'TX',
}

const cert: FinishCertificateConfig = {
  enabled: true,
  minRatePct: 80,
  signerName: 'HT A',
  signatureImagePath: null,
  sealImagePath: null,
}

function reg(
  id: string,
  overrides: Partial<FinishRegistrationInput> = {},
): FinishRegistrationInput {
  return {
    registrationId: id,
    memberId: `m-${id}`,
    orgUnitId: 'gd-i',
    participation: 'official',
    phapDanh: `P${id}`,
    theDanh: `T${id}`,
    sanghaType: 'tang',
    giaoPhamHePhaiRank: 'ty_kheo',
    orgUnitName: 'GD I',
    sortIndex: Number(id.replace(/\D/g, '') || 0),
    ...overrides,
  }
}

describe('assertRetreatNotFinished / assertCanFinishRetreat', () => {
  it('refuses writes on a finished retreat (R49)', () => {
    expect(() => assertRetreatNotFinished('finished')).toThrow(DomainError)
    expect(() => assertRetreatNotFinished('finalized')).not.toThrow()
  })

  it('allows finish only from finalized (R43)', () => {
    expect(() => assertCanFinishRetreat('finalized')).not.toThrow()
    expect(() => assertCanFinishRetreat('closed')).toThrow(DomainError)
    expect(() => assertCanFinishRetreat('finished')).toThrow(DomainError)
  })
})

describe('retreatCertificateYear', () => {
  it('prefers the retreat start year', () => {
    expect(retreatCertificateYear('2025-12-01', '2026-07-25T03:00:00.000Z')).toBe(2025)
  })

  it('falls back to GMT+7 year of now', () => {
    expect(retreatCertificateYear(null, '2026-07-25T03:00:00.000Z')).toBe(2026)
  })
})

describe('computeFinishOutcomes', () => {
  const sessions: FinishSessionInput[] = [
    { id: 's1', elapsed: true },
    { id: 's2', elapsed: true },
    { id: 's3', elapsed: false },
  ]

  it('drops future sessions from the rate and issues certs at the threshold (R44, R46, AC37)', () => {
    const attendance: FinishAttendanceInput[] = [
      { registrationId: '1', sessionId: 's1', present: true },
      { registrationId: '1', sessionId: 's2', present: true },
      { registrationId: '1', sessionId: 's3', present: false },
      { registrationId: '2', sessionId: 's1', present: true },
      { registrationId: '2', sessionId: 's2', present: false },
    ]
    const { preview, outcomes } = computeFinishOutcomes({
      sessions,
      registrations: [reg('1'), reg('2'), reg('3', { participation: 'withdrawn' })],
      attendance,
      certificate: cert,
      retreat,
      nowIso: '2026-07-25T03:00:00.000Z',
    })

    expect(preview.futureSessionCount).toBe(1)
    expect(preview.elapsedSessionCount).toBe(2)
    expect(preview.historyCount).toBe(2)
    expect(preview.passedCount).toBe(1)
    expect(preview.notPassedCount).toBe(1)
    expect(preview.certificateCount).toBe(1)

    const a = outcomes.find((o) => o.registrationId === '1')!
    const b = outcomes.find((o) => o.registrationId === '2')!
    expect(a.rate).toBe(1)
    expect(a.participation).toBe('completed')
    expect(a.certificateNumber).toBe('KT-2026-abc1-0001')
    expect(a.certificateData?.retreatName).toBe('Khoa A')
    expect(a.certificateData).not.toHaveProperty('cccd')
    expect(b.rate).toBe(0.5)
    expect(b.participation).toBe('not_passed')
    expect(b.certificateNumber).toBeNull()
    expect(outcomes.some((o) => o.registrationId === '3')).toBe(false)
  })

  it('skips history when present count is 0 but still sets not_passed (R45)', () => {
    const { preview, outcomes } = computeFinishOutcomes({
      sessions,
      registrations: [reg('1')],
      attendance: [],
      certificate: cert,
      retreat,
      nowIso: '2026-07-25T03:00:00.000Z',
    })
    expect(preview.historyCount).toBe(0)
    expect(outcomes[0]?.writeHistory).toBe(false)
    expect(outcomes[0]?.participation).toBe('not_passed')
  })

  it('with no sessions: history for every official, rate null, no certs (R45)', () => {
    const { preview, outcomes } = computeFinishOutcomes({
      sessions: [],
      registrations: [reg('1'), reg('2', { participation: 'withdrawn' })],
      attendance: [],
      certificate: cert,
      retreat,
      nowIso: '2026-07-25T03:00:00.000Z',
    })
    expect(preview.historyCount).toBe(1)
    expect(preview.certificateCount).toBe(0)
    expect(outcomes).toHaveLength(1)
    expect(outcomes[0]?.rate).toBeNull()
    expect(outcomes[0]?.writeHistory).toBe(true)
    expect(outcomes[0]?.participation).toBe('completed')
    expect(outcomes[0]?.certificateNumber).toBeNull()
  })

  it('does not issue certificates when disabled', () => {
    const { preview, outcomes } = computeFinishOutcomes({
      sessions: [{ id: 's1', elapsed: true }],
      registrations: [reg('1')],
      attendance: [{ registrationId: '1', sessionId: 's1', present: true }],
      certificate: { ...cert, enabled: false },
      retreat,
      nowIso: '2026-07-25T03:00:00.000Z',
    })
    expect(preview.passedCount).toBe(1)
    expect(preview.certificateCount).toBe(0)
    expect(outcomes[0]?.certificateNumber).toBeNull()
  })
})
