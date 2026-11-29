import { describe, expect, it } from 'vitest'
import { canShowElectronicCertificate } from './retreatCertificateRules'

describe('canShowElectronicCertificate (AC42)', () => {
  it('shows only when finished, completed and a number exists', () => {
    expect(
      canShowElectronicCertificate({
        retreatStatus: 'finished',
        participation: 'completed',
        certificateNumber: 'KT-2026-BDTT-0042',
      }),
    ).toBe(true)
  })

  it('hides when the retreat is not finished or the person did not complete', () => {
    expect(
      canShowElectronicCertificate({
        retreatStatus: 'finalized',
        participation: 'completed',
        certificateNumber: 'KT-2026-BDTT-0042',
      }),
    ).toBe(false)
    expect(
      canShowElectronicCertificate({
        retreatStatus: 'finished',
        participation: 'not_passed',
        certificateNumber: null,
      }),
    ).toBe(false)
    expect(
      canShowElectronicCertificate({
        retreatStatus: 'finished',
        participation: 'completed',
        certificateNumber: null,
      }),
    ).toBe(false)
  })
})
