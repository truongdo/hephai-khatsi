import { giaoPhamHePhaiRankOrder } from './giaoPhamHePhaiRankOrder'
import { ranksForMinGiaoPham } from './retreatAttendeeSort'
import type { RetreatDoiTuong, RetreatMinGiaoPham } from './retreat'
import type { SanghaType } from './types'

/** R17 object-eligibility warnings shown to staff only (never blocking). */
export type EligibilityWarning =
  | 'wrong_gioi_bo'
  | 'insufficient_giao_pham'
  | 'insufficient_ha_lap'
  | 'missing_giao_pham_or_ha_lap'

export type EligibilityMember = {
  sanghaType: SanghaType
  giaoPhamHePhaiRank?: string | null
  haLap?: number | null
}

/**
 * R17 / AC16: warnings from the current profile vs retreat `doiTuong`.
 * Recomputed on each list; never blocks approve or register.
 */
export function retreatEligibilityWarnings(
  doiTuong: RetreatDoiTuong,
  member: EligibilityMember,
): EligibilityWarning[] {
  const warnings: EligibilityWarning[] = []

  if (doiTuong.gioiBo === 'tang' && member.sanghaType !== 'tang') {
    warnings.push('wrong_gioi_bo')
  } else if (doiTuong.gioiBo === 'ni' && member.sanghaType !== 'ni') {
    warnings.push('wrong_gioi_bo')
  }

  let missing = false

  if (doiTuong.minGiaoPham != null) {
    const rank = member.giaoPhamHePhaiRank?.trim() || null
    if (!rank) {
      missing = true
    } else if (!meetsMinGiaoPham(doiTuong.minGiaoPham, member.sanghaType, rank)) {
      warnings.push('insufficient_giao_pham')
    }
  }

  if (doiTuong.minHaLap != null) {
    const haLap = member.haLap
    if (haLap == null || !Number.isFinite(haLap)) {
      missing = true
    } else if (haLap < doiTuong.minHaLap) {
      warnings.push('insufficient_ha_lap')
    }
  }

  if (missing) warnings.push('missing_giao_pham_or_ha_lap')
  return warnings
}

function meetsMinGiaoPham(
  min: RetreatMinGiaoPham,
  sanghaType: SanghaType,
  rank: string,
): boolean {
  const allowed = ranksForMinGiaoPham(min, sanghaType)
  if ((allowed as readonly string[]).includes(rank)) return true
  // Rank higher than the min threshold also qualifies (same scale as R24).
  const memberOrder = giaoPhamHePhaiRankOrder(rank, sanghaType)
  const thresholdRank = allowed[allowed.length - 1]
  const thresholdOrder = giaoPhamHePhaiRankOrder(thresholdRank, sanghaType)
  return memberOrder <= thresholdOrder
}
