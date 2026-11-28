import { describe, expect, it } from 'vitest'
import { DomainError } from './errors'
import {
  assertCanManageOfficialCard,
  assertWithdrawReason,
  canShowElectronicCard,
} from './retreatCardRules'

describe('assertCanManageOfficialCard', () => {
  it('allows official attendees on a finalized retreat', () => {
    expect(() =>
      assertCanManageOfficialCard({ retreatStatus: 'finalized', participation: 'official' }),
    ).not.toThrow()
  })

  it('refuses before finalize and after finish', () => {
    for (const status of ['draft', 'open', 'closed', 'finished'] as const) {
      expect(() =>
        assertCanManageOfficialCard({ retreatStatus: status, participation: 'official' }),
      ).toThrow(DomainError)
    }
  })

  it('refuses non-official participation', () => {
    expect(() =>
      assertCanManageOfficialCard({ retreatStatus: 'finalized', participation: 'withdrawn' }),
    ).toThrow(DomainError)
    expect(() =>
      assertCanManageOfficialCard({ retreatStatus: 'finalized', participation: null }),
    ).toThrow(DomainError)
  })
})

describe('assertWithdrawReason', () => {
  it('trims and returns a non-empty reason', () => {
    expect(assertWithdrawReason('  Bệnh  ')).toBe('Bệnh')
  })

  it('rejects blank reasons', () => {
    expect(() => assertWithdrawReason('   ')).toThrow(DomainError)
  })
})

describe('canShowElectronicCard (R35)', () => {
  it('is true only for official + finalized + token', () => {
    expect(
      canShowElectronicCard({
        retreatStatus: 'finalized',
        participation: 'official',
        qrToken: 'abc',
      }),
    ).toBe(true)
    expect(
      canShowElectronicCard({
        retreatStatus: 'finished',
        participation: 'official',
        qrToken: 'abc',
      }),
    ).toBe(false)
    expect(
      canShowElectronicCard({
        retreatStatus: 'finalized',
        participation: 'withdrawn',
        qrToken: 'abc',
      }),
    ).toBe(false)
    expect(
      canShowElectronicCard({
        retreatStatus: 'finalized',
        participation: 'official',
        qrToken: null,
      }),
    ).toBe(false)
  })
})
