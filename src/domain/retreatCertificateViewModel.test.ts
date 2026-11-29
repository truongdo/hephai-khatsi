import { describe, expect, it } from 'vitest'
import type { RetreatCertificateSnapshot } from './retreatCertificateSnapshot'
import { parseCertificateSnapshot } from './retreatCertificateSnapshot'
import {
  CERTIFICATE_ORG_HEADER,
  CERTIFICATE_TITLE,
  certificateIssuerLabel,
  certificateLookupPath,
  certificateQrUrl,
  defaultCertificateSignerLabel,
  toCertificateLookupViewModel,
  toCertificatePdfViewModel,
} from './retreatCertificateViewModel'

const sample: RetreatCertificateSnapshot = {
  retreatId: 'r1',
  retreatName: 'Khoá Bồi dưỡng Trụ trì 2026',
  retreatType: 'he_phai',
  retreatLoai: 'boi_duong_tru_tri',
  retreatCode: 'BDTT',
  startDate: '2026-11-10',
  endDate: '2026-11-14',
  diaDiem: 'Tịnh xá Ngọc Phương',
  phapDanh: 'Giác Hạnh',
  theDanh: 'Trần Văn B',
  sanghaType: 'tang',
  giaoPhamHePhaiRank: 'thuong_toa',
  orgUnitName: 'Giáo đoàn II',
  rate: 100,
  minRatePct: 80,
  signerName: '',
  signatureImagePath: 'retreats/r1/signature-abc.jpg',
  sealImagePath: null,
  certificateNumber: 'KT-2026-BDTT-0042',
}

describe('retreatCertificateViewModel (AC41)', () => {
  it('builds the mock-up PDF wording and QR path', () => {
    const view = toCertificatePdfViewModel(sample, {
      origin: 'https://example.com',
    })
    expect(view.orgHeader).toBe(CERTIFICATE_ORG_HEADER)
    expect(view.title).toBe(CERTIFICATE_TITLE)
    expect(view.danhXungPhapDanh).toContain('Giác Hạnh')
    expect(view.theDanhLine).toContain('Trần Văn B')
    expect(view.theDanhLine).toContain('Giáo đoàn II')
    expect(view.retreatName).toBe(sample.retreatName)
    expect(view.dateAndPlace).toContain('10/11/2026')
    expect(view.dateAndPlace).toContain('Tịnh xá Ngọc Phương')
    expect(view.signerLabel).toBe(defaultCertificateSignerLabel('he_phai'))
    expect(view.qrUrl).toBe('https://example.com/cn/KT-2026-BDTT-0042')
    expect(view.number).toBe('KT-2026-BDTT-0042')
  })

  it('prefers the configured signer name over the default', () => {
    const view = toCertificatePdfViewModel(
      { ...sample, signerName: 'HT. Minh Đăng' },
      { origin: 'https://example.com' },
    )
    expect(view.signerLabel).toBe('HT. Minh Đăng')
  })

  it('lookup view exposes only public fields (no phone / CCCD / DOB)', () => {
    const view = toCertificateLookupViewModel(sample)
    expect(view).toEqual({
      found: true,
      number: 'KT-2026-BDTT-0042',
      danhXungPhapDanh: expect.stringContaining('Giác Hạnh'),
      retreatName: sample.retreatName,
      dateRange: '10/11/2026 – 14/11/2026',
      issuer: certificateIssuerLabel('he_phai'),
    })
    const json = JSON.stringify(view)
    expect(json).not.toMatch(/SĐT|CCCD|ngày sinh|phone|cccd|ngaySinh/i)
  })

  it('parses finish snapshots and rejects empty payloads', () => {
    expect(parseCertificateSnapshot(sample)?.certificateNumber).toBe(sample.certificateNumber)
    expect(parseCertificateSnapshot({})).toBeNull()
    expect(parseCertificateSnapshot(null)).toBeNull()
  })

  it('builds the public lookup path', () => {
    expect(certificateLookupPath('KT-2026-BDTT-0042')).toBe('/cn/KT-2026-BDTT-0042')
    expect(certificateQrUrl('KT-2026-A/B', 'https://x.test/')).toBe(
      'https://x.test/cn/KT-2026-A%2FB',
    )
  })
})
