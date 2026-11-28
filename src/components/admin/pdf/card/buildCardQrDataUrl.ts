import QRCode from 'qrcode'
import { retreatCardQrPayload } from '#/domain/retreatCard'

/** PNG data URL whose payload is the raw `qr_token` (attendance scan input). */
export async function buildCardQrDataUrl(qrToken: string, size = 256): Promise<string> {
  return QRCode.toDataURL(retreatCardQrPayload(qrToken), {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: size,
    type: 'image/png',
  })
}
