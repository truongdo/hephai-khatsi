import { describe, expect, it } from 'vitest'
import { compareRetreatAttendees, RETREAT_ATTENDEE_ORDER_SQL } from './retreatAttendeeSort'

function attendee(
  overrides: Partial<Parameters<typeof compareRetreatAttendees>[0]> = {},
): Parameters<typeof compareRetreatAttendees>[0] {
  return {
    skipOrgUnitOrder: false,
    orgUnitSortOrder: 1,
    sanghaType: 'tang',
    giaoPhamHePhaiRank: 'ty_kheo',
    thoGioiTyKheoYear: 2010,
    sapXepHaLap: 'ty_kheo:2010-01-01',
    haLap: 10,
    phapDanh: 'A',
    ...overrides,
  }
}

describe('compareRetreatAttendees', () => {
  it('orders by org unit, then rank (Tăng/Ni), then ty-kheo year, ha lap, pháp danh (R24)', () => {
    const gd1 = attendee({ orgUnitSortOrder: 1, phapDanh: 'Z' })
    const gd2 = attendee({ orgUnitSortOrder: 2, phapDanh: 'A' })
    expect(compareRetreatAttendees(gd1, gd2)).toBeLessThan(0)

    const thuongToa = attendee({ giaoPhamHePhaiRank: 'thuong_toa' })
    const saDi = attendee({ giaoPhamHePhaiRank: 'sa_di' })
    expect(compareRetreatAttendees(thuongToa, saDi)).toBeLessThan(0)

    const early = attendee({ thoGioiTyKheoYear: 2005 })
    const late = attendee({ thoGioiTyKheoYear: 2015 })
    expect(compareRetreatAttendees(early, late)).toBeLessThan(0)

    const missingYear = attendee({ thoGioiTyKheoYear: null })
    expect(compareRetreatAttendees(early, missingYear)).toBeLessThan(0)

    const highHa = attendee({
      sapXepHaLap: null,
      haLap: 20,
      thoGioiTyKheoYear: 2010,
      giaoPhamHePhaiRank: 'ty_kheo',
    })
    const lowHa = attendee({
      sapXepHaLap: null,
      haLap: 5,
      thoGioiTyKheoYear: 2010,
      giaoPhamHePhaiRank: 'ty_kheo',
    })
    expect(compareRetreatAttendees(highHa, lowHa)).toBeLessThan(0)

    const a = attendee({ phapDanh: 'An' })
    const b = attendee({ phapDanh: 'Bình' })
    expect(compareRetreatAttendees(a, b)).toBeLessThan(0)
  })

  it('skips org unit order for giao_doan level', () => {
    const a = attendee({ skipOrgUnitOrder: true, orgUnitSortOrder: 9, phapDanh: 'A' })
    const b = attendee({ skipOrgUnitOrder: true, orgUnitSortOrder: 1, phapDanh: 'B' })
    expect(compareRetreatAttendees(a, b)).toBeLessThan(0)
  })

  it('orders Ni ranks with the ni thang', () => {
    const niTruong = attendee({
      sanghaType: 'ni',
      giaoPhamHePhaiRank: 'ni_truong',
    })
    const saDiNi = attendee({
      sanghaType: 'ni',
      giaoPhamHePhaiRank: 'sa_di_ni',
    })
    expect(compareRetreatAttendees(niTruong, saDiNi)).toBeLessThan(0)
  })
})

describe('RETREAT_ATTENDEE_ORDER_SQL', () => {
  it('references org sort, rank, ty-kheo year and ha lap', () => {
    expect(RETREAT_ATTENDEE_ORDER_SQL).toContain('o.sort_order')
    expect(RETREAT_ATTENDEE_ORDER_SQL).toContain('tho_gioi_ty_kheo_year')
    expect(RETREAT_ATTENDEE_ORDER_SQL).toContain('sap_xep_ha_lap')
  })
})
