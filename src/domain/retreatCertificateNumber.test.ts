import { describe, expect, it } from 'vitest'
import { certificateNumber } from './retreatCertificateNumber'

describe('certificateNumber', () => {
  it('formats KT-year-code-seq (R46)', () => {
    expect(certificateNumber(2026, 'ab12cd', 1)).toBe('KT-2026-ab12cd-0001')
    expect(certificateNumber(2026, 'x', 42)).toBe('KT-2026-x-0042')
  })
})
