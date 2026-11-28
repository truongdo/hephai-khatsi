import { describe, expect, it } from 'vitest'
import { MISSING_GIAO_PHAM_HE_PHAI_RANK_ORDER } from './giaoPhamHePhaiRankOrder'
import {
  buildMemberListSortKeys,
  buildTempleListSortKeys,
  buildMemberDerivedSortFields,
  listCityNameFromDiaChiMoi,
  thoGioiTyKheoYearFromMember,
} from './listSortKeys'
import type { Member } from './types'

describe('listCityNameFromDiaChiMoi', () => {
  it('reads cityName from structured address', () => {
    expect(
      listCityNameFromDiaChiMoi({
        cityCode: '01',
        cityName: 'Hà Nội',
        wardCode: '00001',
        wardName: 'Phường A',
      }),
    ).toBe('Hà Nội')
  })

  it('returns empty string for legacy string or missing', () => {
    expect(listCityNameFromDiaChiMoi('123 đường')).toBe('')
    expect(listCityNameFromDiaChiMoi(undefined)).toBe('')
  })
})

describe('buildTempleListSortKeys', () => {
  it('includes orgUnitName and city', () => {
    expect(
      buildTempleListSortKeys({
        orgUnitName: 'Giáo đoàn I',
        diaChiMoi: {
          cityCode: '01',
          cityName: 'Đà Nẵng',
          wardCode: 'x',
          wardName: 'y',
        },
      }),
    ).toEqual({ listCityName: 'Đà Nẵng', orgUnitName: 'Giáo đoàn I' })
  })
})

describe('buildMemberListSortKeys', () => {
  it('maps rank to hierarchy order', () => {
    expect(
      buildMemberListSortKeys({
        sanghaType: 'tang',
        orgUnitName: 'Giáo đoàn II',
        giaoPhamHePhaiRank: 'dai_duc',
      }),
    ).toEqual({
      orgUnitName: 'Giáo đoàn II',
      giaoPhamHePhaiRankOrder: 2,
    })
  })

  it('uses sentinel when rank missing', () => {
    expect(
      buildMemberListSortKeys({
        sanghaType: 'ni',
        orgUnitName: 'Ni giới Giáo đoàn I',
      }).giaoPhamHePhaiRankOrder,
    ).toBe(MISSING_GIAO_PHAM_HE_PHAI_RANK_ORDER)
  })
})

describe('thoGioiTyKheoYearFromMember', () => {
  it('reads the hệ phái date of a tăng', () => {
    expect(
      thoGioiTyKheoYearFromMember({
        sanghaType: 'tang',
        gioiTyKheo: { ngayGh: '1990-04-08', ngayHePhai: '1991-04-15' },
      }),
    ).toBe(1991)
  })

  it('falls back to ngayGh when there is no hệ phái date', () => {
    expect(
      thoGioiTyKheoYearFromMember({
        sanghaType: 'tang',
        gioiTyKheo: { ngayGh: '1990-04-08', ngayHePhai: '' },
      }),
    ).toBe(1990)
  })

  it('reads the tỳ-kheo-ni precept for a ni', () => {
    expect(
      thoGioiTyKheoYearFromMember({
        sanghaType: 'ni',
        gioiTyKheo: { ngayGh: '1980-01-01' },
        gioiTyKheoNi: { ngayGh: '2001-04-08' },
      }),
    ).toBe(2001)
  })

  it('is null without a usable date', () => {
    expect(thoGioiTyKheoYearFromMember({ sanghaType: 'tang' })).toBeNull()
    expect(
      thoGioiTyKheoYearFromMember({ sanghaType: 'tang', gioiTyKheo: { ngayGh: '99' } }),
    ).toBeNull()
  })
})

describe('buildMemberDerivedSortFields', () => {
  it('includes thoGioiTyKheoYear', () => {
    const member = {
      sanghaType: 'tang',
      gioiTyKheo: { ngayGh: '1990-04-08' },
    } as Member
    expect(buildMemberDerivedSortFields(member, 'Giáo đoàn I').thoGioiTyKheoYear).toBe(1990)
  })
})
