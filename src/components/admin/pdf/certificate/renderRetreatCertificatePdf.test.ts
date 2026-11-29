import { describe, expect, it } from 'vitest'
import {
  CERTIFICATE_CERTIFY_LABEL,
  CERTIFICATE_COMPLETED_LABEL,
  CERTIFICATE_ORG_HEADER,
  CERTIFICATE_TITLE,
  type RetreatCertificatePdfViewModel,
} from '#/domain/retreatCertificateViewModel'
import { renderRetreatCertificatesPdfBlob } from './renderRetreatCertificatePdf'

const PIXEL_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

const sampleVm: RetreatCertificatePdfViewModel = {
  number: 'KT-2026-0001',
  orgHeader: CERTIFICATE_ORG_HEADER,
  title: CERTIFICATE_TITLE,
  certifyLabel: CERTIFICATE_CERTIFY_LABEL,
  danhXungPhapDanh: 'Tỳ kheo Giác Hạnh',
  theDanhLine: 'Thế danh: Nguyễn Văn A · Giáo đoàn I',
  completedLabel: CERTIFICATE_COMPLETED_LABEL,
  retreatName: 'Khóa tu mùa Xuân',
  dateAndPlace: 'từ 01/02/2026 đến 03/02/2026 tại Tịnh xá Ngọc Viên',
  signerLabel: 'TM. Ban Thư ký Giáo đoàn',
  qrUrl: 'https://example.com/cn/KT-2026-0001',
  signatureImagePath: null,
  sealImagePath: null,
}

describe('renderRetreatCertificatesPdfBlob', () => {
  it('returns a non-empty PDF blob for one certificate', async () => {
    const blob = await renderRetreatCertificatesPdfBlob([
      { viewModel: sampleVm, qrDataUrl: PIXEL_PNG, signatureDataUrl: null, sealDataUrl: null },
    ])
    expect(blob.type).toBe('application/pdf')
    expect(blob.size).toBeGreaterThan(100)
  }, 30_000)

  it('renders signature and seal images when present', async () => {
    const blob = await renderRetreatCertificatesPdfBlob([
      {
        viewModel: sampleVm,
        qrDataUrl: PIXEL_PNG,
        signatureDataUrl: PIXEL_PNG,
        sealDataUrl: PIXEL_PNG,
      },
    ])
    expect(blob.size).toBeGreaterThan(100)
  }, 30_000)
})
