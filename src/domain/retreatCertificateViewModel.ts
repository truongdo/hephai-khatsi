import { rankLabel } from '#/components/filler/fillerFormOptions'
import type { RetreatType } from '#/domain/retreat'
import type { SanghaType } from '#/domain/types'
import type { RetreatCertificateSnapshot } from './retreatCertificateSnapshot'

/** R48 PDF fields drawn on one A4-landscape certificate page. */
export type RetreatCertificatePdfViewModel = {
  number: string
  orgHeader: string
  title: string
  certifyLabel: string
  danhXungPhapDanh: string
  theDanhLine: string
  completedLabel: string
  retreatName: string
  dateAndPlace: string
  signerLabel: string
  qrUrl: string
  signatureImagePath: string | null
  sealImagePath: string | null
}

/** Public `/cn/$so` card (AC41) — no SĐT / CCCD / ngày sinh. */
export type RetreatCertificateLookupViewModel = {
  found: true
  number: string
  danhXungPhapDanh: string
  retreatName: string
  dateRange: string
  issuer: string
}

export const CERTIFICATE_ORG_HEADER = 'GIÁO HỘI PHẬT GIÁO VIỆT NAM · HỆ PHÁI KHẤT SĨ'
export const CERTIFICATE_TITLE = 'GIẤY CHỨNG NHẬN'
export const CERTIFICATE_CERTIFY_LABEL = 'Chứng nhận'
export const CERTIFICATE_COMPLETED_LABEL = 'Đã tham dự và hoàn thành'

/** Mock-up default when the retreat form left "Người ký" empty. */
export function defaultCertificateSignerLabel(retreatType: RetreatType): string {
  return retreatType === 'he_phai' ? 'TM. Ban Thư ký Hệ phái' : 'TM. Ban Thư ký Giáo đoàn'
}

export function certificateIssuerLabel(retreatType: RetreatType): string {
  return retreatType === 'he_phai' ? 'Ban Thư ký Hệ phái' : 'Ban Thư ký Giáo đoàn'
}

export function certificateLookupPath(number: string): string {
  return `/cn/${encodeURIComponent(number)}`
}

export function certificateQrUrl(number: string, origin: string): string {
  const base = origin.replace(/\/$/, '')
  return `${base}${certificateLookupPath(number)}`
}

function formatDateVi(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return value
  const [, year, month, day] = match
  return `${day}/${month}/${year}`
}

export function formatCertificateDateRange(start: string, end: string): string {
  if (!start && !end) return ''
  if (start === end || !end) return formatDateVi(start)
  if (!start) return formatDateVi(end)
  return `${formatDateVi(start)} – ${formatDateVi(end)}`
}

function danhXungPhapDanhOf(
  phapDanh: string,
  sanghaType: SanghaType,
  giaoPhamHePhaiRank: string | null,
): string {
  const rank = rankLabel(giaoPhamHePhaiRank ?? undefined, sanghaType)
  const name = phapDanh.trim()
  return [rank, name].filter(Boolean).join(' ').trim()
}

function theDanhLineOf(theDanh: string, orgUnitName: string): string {
  const parts: string[] = []
  if (theDanh.trim()) parts.push(`Thế danh: ${theDanh.trim()}`)
  if (orgUnitName.trim()) parts.push(orgUnitName.trim())
  return parts.join(' · ')
}

function dateAndPlaceOf(start: string, end: string, diaDiem: string): string {
  const range = formatCertificateDateRange(start, end)
  const fromTo =
    start && end
      ? `từ ${formatDateVi(start)} đến ${formatDateVi(end)}`
      : range
        ? `ngày ${range}`
        : ''
  if (fromTo && diaDiem.trim()) return `${fromTo} tại ${diaDiem.trim()}`
  if (fromTo) return fromTo
  return diaDiem.trim()
}

export function toCertificatePdfViewModel(
  snapshot: RetreatCertificateSnapshot,
  options: { origin: string } = { origin: '' },
): RetreatCertificatePdfViewModel {
  const signer =
    snapshot.signerName.trim() || defaultCertificateSignerLabel(snapshot.retreatType)
  return {
    number: snapshot.certificateNumber,
    orgHeader: CERTIFICATE_ORG_HEADER,
    title: CERTIFICATE_TITLE,
    certifyLabel: CERTIFICATE_CERTIFY_LABEL,
    danhXungPhapDanh: danhXungPhapDanhOf(
      snapshot.phapDanh,
      snapshot.sanghaType,
      snapshot.giaoPhamHePhaiRank,
    ),
    theDanhLine: theDanhLineOf(snapshot.theDanh, snapshot.orgUnitName),
    completedLabel: CERTIFICATE_COMPLETED_LABEL,
    retreatName: snapshot.retreatName,
    dateAndPlace: dateAndPlaceOf(snapshot.startDate, snapshot.endDate, snapshot.diaDiem),
    signerLabel: signer,
    qrUrl: certificateQrUrl(snapshot.certificateNumber, options.origin),
    signatureImagePath: snapshot.signatureImagePath,
    sealImagePath: snapshot.sealImagePath,
  }
}

export function toCertificateLookupViewModel(
  snapshot: RetreatCertificateSnapshot,
): RetreatCertificateLookupViewModel {
  return {
    found: true,
    number: snapshot.certificateNumber,
    danhXungPhapDanh: danhXungPhapDanhOf(
      snapshot.phapDanh,
      snapshot.sanghaType,
      snapshot.giaoPhamHePhaiRank,
    ),
    retreatName: snapshot.retreatName,
    dateRange: formatCertificateDateRange(snapshot.startDate, snapshot.endDate),
    issuer: certificateIssuerLabel(snapshot.retreatType),
  }
}
