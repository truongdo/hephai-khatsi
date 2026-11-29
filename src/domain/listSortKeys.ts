import type { AddressValue } from './address'
import { isStructuredAddress } from './address'
import { giaoPhamHePhaiRankOrder } from './giaoPhamHePhaiRankOrder'
import { buildMemberHaLapSortKeyFromMember, memberHaLapTabRank } from './haLapSortKey'
import type { Member, SanghaType } from './types'

export function listCityNameFromDiaChiMoi(
  diaChiMoi: AddressValue | string | undefined,
): string {
  if (!isStructuredAddress(diaChiMoi)) return ''
  return diaChiMoi.cityName ?? ''
}

export function buildTempleListSortKeys(input: {
  diaChiMoi?: AddressValue | string
  orgUnitName: string
}): { listCityName: string; orgUnitName: string } {
  return {
    listCityName: listCityNameFromDiaChiMoi(input.diaChiMoi),
    orgUnitName: input.orgUnitName,
  }
}

export function buildMemberListSortKeys(input: {
  sanghaType: SanghaType
  orgUnitName: string
  giaoPhamHePhaiRank?: string
}): {
  orgUnitName: string
  giaoPhamHePhaiRankOrder: number
} {
  return {
    orgUnitName: input.orgUnitName,
    giaoPhamHePhaiRankOrder: giaoPhamHePhaiRankOrder(
      input.giaoPhamHePhaiRank,
      input.sanghaType,
    ),
  }
}

/** Year of thọ giới Tỳ-kheo / Tỳ-kheo-ni for attendee sort (R24). */
export function thoGioiTyKheoYearFromMember(
  member: Pick<Member, 'sanghaType' | 'gioiTyKheo' | 'gioiTyKheoNi'>,
): number | null {
  const precept = member.sanghaType === 'tang' ? member.gioiTyKheo : member.gioiTyKheoNi
  const raw = precept?.ngayHePhai || precept?.ngayGh || ''
  if (raw.length < 4) return null
  const year = Number(raw.slice(0, 4))
  return Number.isFinite(year) ? year : null
}

export function buildMemberDerivedSortFields(
  member: Member,
  orgUnitName: string,
): Pick<Member, 'orgUnitName' | 'giaoPhamHePhaiRankOrder' | 'sapXepHaLap' | 'haLapTabRank'> & {
  thoGioiTyKheoYear: number | null
} {
  return {
    ...buildMemberListSortKeys({
      sanghaType: member.sanghaType,
      orgUnitName,
      giaoPhamHePhaiRank: member.giaoPhamHePhai?.rank,
    }),
    sapXepHaLap: buildMemberHaLapSortKeyFromMember(member),
    haLapTabRank: memberHaLapTabRank(member),
    thoGioiTyKheoYear: thoGioiTyKheoYearFromMember(member),
  }
}
