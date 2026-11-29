import QRCode from 'qrcode'

/** PNG data URL whose payload is the full public lookup URL (`<origin>/cn/<number>`). */
export async function buildCertificateQrDataUrl(qrUrl: string, size = 160): Promise<string> {
  return QRCode.toDataURL(qrUrl, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: size,
    type: 'image/png',
  })
}
