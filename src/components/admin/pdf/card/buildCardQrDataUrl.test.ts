import { describe, expect, it } from 'vitest'
import QRCode from 'qrcode'
import { retreatCardQrPayload } from '#/domain/retreatCard'
import { buildCardQrDataUrl } from './buildCardQrDataUrl'

function payloadFromCreated(token: string): string {
  const created = QRCode.create(token, { errorCorrectionLevel: 'M' })
  return created.segments
    .map((segment) => {
      const data = segment.data as string | number[] | Uint8Array
      if (typeof data === 'string') return data
      return String.fromCharCode(...Array.from(data))
    })
    .join('')
}

describe('buildCardQrDataUrl', () => {
  it('encodes the raw qr_token so a scan reads that exact string (AC27 / AC28)', async () => {
    const token = 'a'.repeat(64)
    expect(retreatCardQrPayload(token)).toBe(token)

    const dataUrl = await buildCardQrDataUrl(token)
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true)
    expect(payloadFromCreated(token)).toBe(token)
    expect(await buildCardQrDataUrl(token)).toBe(dataUrl)
  })
})
