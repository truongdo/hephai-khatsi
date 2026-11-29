import type { RetreatLoai, RetreatType } from '#/domain/retreat'
import type { SanghaType } from '#/domain/types'

/**
 * Frozen JSON in `retreat_certificates.data` at finish (R46 / R48).
 * Never includes SĐT, CCCD or ngày sinh (AC41).
 */
export type RetreatCertificateSnapshot = {
  retreatId: string
  retreatName: string
  retreatType: RetreatType
  retreatLoai: RetreatLoai
  retreatCode: string
  startDate: string
  endDate: string
  diaDiem: string
  phapDanh: string
  theDanh: string
  sanghaType: SanghaType
  giaoPhamHePhaiRank: string | null
  orgUnitName: string
  rate: number | null
  minRatePct: number
  signerName: string
  signatureImagePath: string | null
  sealImagePath: string | null
  certificateNumber: string
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** Parse the finish-time snapshot; unknown / partial rows stay usable for lookup. */
export function parseCertificateSnapshot(data: unknown): RetreatCertificateSnapshot | null {
  if (!data || typeof data !== 'object') return null
  const row = data as Record<string, unknown>
  const certificateNumber = asString(row.certificateNumber)
  if (!certificateNumber) return null
  const retreatType = row.retreatType === 'he_phai' || row.retreatType === 'giao_doan' ? row.retreatType : 'giao_doan'
  const sanghaType: SanghaType = row.sanghaType === 'ni' ? 'ni' : 'tang'
  return {
    retreatId: asString(row.retreatId),
    retreatName: asString(row.retreatName),
    retreatType,
    retreatLoai: (asString(row.retreatLoai, 'khac') as RetreatLoai) || 'khac',
    retreatCode: asString(row.retreatCode),
    startDate: asString(row.startDate),
    endDate: asString(row.endDate),
    diaDiem: asString(row.diaDiem),
    phapDanh: asString(row.phapDanh),
    theDanh: asString(row.theDanh),
    sanghaType,
    giaoPhamHePhaiRank: asNullableString(row.giaoPhamHePhaiRank),
    orgUnitName: asString(row.orgUnitName),
    rate: asNullableNumber(row.rate),
    minRatePct: asNumber(row.minRatePct, 80),
    signerName: asString(row.signerName),
    signatureImagePath: asNullableString(row.signatureImagePath),
    sealImagePath: asNullableString(row.sealImagePath),
    certificateNumber,
  }
}
