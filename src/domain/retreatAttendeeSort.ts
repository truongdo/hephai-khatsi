import {
  GIAO_PHAM_HE_PHAI_RANKS,
  MISSING_GIAO_PHAM_HE_PHAI_RANK_ORDER,
  giaoPhamHePhaiRankOrder,
} from './giaoPhamHePhaiRankOrder'
import type { SanghaType } from './types'

/**
 * R24 attendee order for lists and exports.
 * SQL fragment assumes aliases: registrations `r`, members `m`, org_units `o`.
 */
export const RETREAT_ATTENDEE_ORDER_SQL = `
  o.sort_order ASC,
  CASE WHEN m.giao_pham_he_phai_rank_order IS NULL THEN ${MISSING_GIAO_PHAM_HE_PHAI_RANK_ORDER}
       ELSE m.giao_pham_he_phai_rank_order END ASC,
  CASE WHEN m.tho_gioi_ty_kheo_year IS NULL THEN 1 ELSE 0 END ASC,
  m.tho_gioi_ty_kheo_year ASC,
  CASE WHEN m.sap_xep_ha_lap IS NULL OR m.sap_xep_ha_lap = '' THEN 1 ELSE 0 END ASC,
  m.sap_xep_ha_lap DESC,
  COALESCE(json_extract(m.data, '$.phapDanh'), '') COLLATE NOCASE ASC,
  r.id ASC
`.replace(/\s+/g, ' ').trim()

export type RetreatAttendeeSortInput = {
  /** Skip org-unit ordering for a giao_doan-level retreat. */
  skipOrgUnitOrder: boolean
  orgUnitSortOrder: number | null
  sanghaType: SanghaType
  giaoPhamHePhaiRank: string | undefined
  thoGioiTyKheoYear: number | null
  sapXepHaLap: string | null | undefined
  /** Fallback when sapXepHaLap is missing: higher ha lap first. */
  haLap: number | null | undefined
  phapDanh: string | null | undefined
}

function cmpNullLastNum(a: number | null, b: number | null, asc: boolean): number {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  return asc ? a - b : b - a
}

function cmpNullLastStr(a: string | null | undefined, b: string | null | undefined, asc: boolean): number {
  const emptyA = a == null || a === ''
  const emptyB = b == null || b === ''
  if (emptyA && emptyB) return 0
  if (emptyA) return 1
  if (emptyB) return -1
  const c = a!.localeCompare(b!, 'vi', { sensitivity: 'base' })
  return asc ? c : -c
}

/** Compare two attendees per R24 (missing data last within each key). */
export function compareRetreatAttendees(
  a: RetreatAttendeeSortInput,
  b: RetreatAttendeeSortInput,
): number {
  if (!a.skipOrgUnitOrder) {
    const org = cmpNullLastNum(a.orgUnitSortOrder, b.orgUnitSortOrder, true)
    if (org !== 0) return org
  }

  const rankA = giaoPhamHePhaiRankOrder(a.giaoPhamHePhaiRank, a.sanghaType)
  const rankB = giaoPhamHePhaiRankOrder(b.giaoPhamHePhaiRank, b.sanghaType)
  if (rankA !== rankB) return rankA - rankB

  const year = cmpNullLastNum(a.thoGioiTyKheoYear, b.thoGioiTyKheoYear, true)
  if (year !== 0) return year

  const haLapKey = cmpNullLastStr(a.sapXepHaLap, b.sapXepHaLap, false)
  if (haLapKey !== 0) return haLapKey

  const haLap = cmpNullLastNum(a.haLap ?? null, b.haLap ?? null, false)
  if (haLap !== 0) return haLap

  return cmpNullLastStr(a.phapDanh, b.phapDanh, true)
}

/** Ranks that satisfy a retreat `minGiaoPham` for a sangha (contract item 2). */
export function ranksForMinGiaoPham(
  min: 'sa_di' | 'ty_kheo' | 'dai_duc' | 'thuong_toa',
  sanghaType: SanghaType,
): readonly string[] {
  const map: Record<typeof min, { tang: string; ni: string }> = {
    sa_di: { tang: 'sa_di', ni: 'sa_di_ni' },
    ty_kheo: { tang: 'ty_kheo', ni: 'ty_kheo_ni' },
    dai_duc: { tang: 'dai_duc', ni: 'ni_su' },
    thuong_toa: { tang: 'thuong_toa', ni: 'ni_truong' },
  }
  const threshold = map[min][sanghaType]
  const order = GIAO_PHAM_HE_PHAI_RANKS[sanghaType]
  const index = order.indexOf(threshold as (typeof order)[number])
  if (index < 0) return order
  return order.slice(0, index + 1)
}
