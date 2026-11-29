import { describe, expect, it } from 'vitest'
import { DEFAULT_RETREAT_DOI_TUONG } from './retreat'
import { retreatEligibilityWarnings } from './retreatEligibility'

describe('retreatEligibilityWarnings (R17)', () => {
  it('returns no warnings when doiTuong has no constraints', () => {
    expect(
      retreatEligibilityWarnings(DEFAULT_RETREAT_DOI_TUONG, {
        sanghaType: 'tang',
        giaoPhamHePhaiRank: 'sa_di',
        haLap: 1,
      }),
    ).toEqual([])
  })

  it('flags wrong gioi bo', () => {
    expect(
      retreatEligibilityWarnings(
        { ...DEFAULT_RETREAT_DOI_TUONG, gioiBo: 'tang' },
        { sanghaType: 'ni', giaoPhamHePhaiRank: 'ni_su', haLap: 10 },
      ),
    ).toContain('wrong_gioi_bo')
    expect(
      retreatEligibilityWarnings(
        { ...DEFAULT_RETREAT_DOI_TUONG, gioiBo: 'ni' },
        { sanghaType: 'tang', giaoPhamHePhaiRank: 'dai_duc', haLap: 10 },
      ),
    ).toContain('wrong_gioi_bo')
    expect(
      retreatEligibilityWarnings(
        { ...DEFAULT_RETREAT_DOI_TUONG, gioiBo: 'both' },
        { sanghaType: 'ni' },
      ),
    ).not.toContain('wrong_gioi_bo')
  })

  it('flags insufficient giao pham on the he-phai rank scale', () => {
    const doiTuong = {
      ...DEFAULT_RETREAT_DOI_TUONG,
      minGiaoPham: 'ty_kheo' as const,
    }
    expect(
      retreatEligibilityWarnings(doiTuong, {
        sanghaType: 'tang',
        giaoPhamHePhaiRank: 'sa_di',
        haLap: 5,
      }),
    ).toContain('insufficient_giao_pham')
    expect(
      retreatEligibilityWarnings(doiTuong, {
        sanghaType: 'tang',
        giaoPhamHePhaiRank: 'ty_kheo',
        haLap: 5,
      }),
    ).not.toContain('insufficient_giao_pham')
    expect(
      retreatEligibilityWarnings(doiTuong, {
        sanghaType: 'tang',
        giaoPhamHePhaiRank: 'hoa_thuong',
        haLap: 5,
      }),
    ).not.toContain('insufficient_giao_pham')
  })

  it('flags insufficient ha lap', () => {
    expect(
      retreatEligibilityWarnings(
        { ...DEFAULT_RETREAT_DOI_TUONG, minHaLap: 10 },
        { sanghaType: 'tang', haLap: 9 },
      ),
    ).toContain('insufficient_ha_lap')
    expect(
      retreatEligibilityWarnings(
        { ...DEFAULT_RETREAT_DOI_TUONG, minHaLap: 10 },
        { sanghaType: 'tang', haLap: 10 },
      ),
    ).not.toContain('insufficient_ha_lap')
  })

  it('flags missing giao pham or ha lap when required (AC16)', () => {
    expect(
      retreatEligibilityWarnings(
        { ...DEFAULT_RETREAT_DOI_TUONG, minGiaoPham: 'sa_di' },
        { sanghaType: 'tang', haLap: 5 },
      ),
    ).toContain('missing_giao_pham_or_ha_lap')
    expect(
      retreatEligibilityWarnings(
        { ...DEFAULT_RETREAT_DOI_TUONG, minHaLap: 5 },
        { sanghaType: 'tang', giaoPhamHePhaiRank: 'ty_kheo' },
      ),
    ).toContain('missing_giao_pham_or_ha_lap')
    // Missing takes precedence over insufficient for the same field.
    expect(
      retreatEligibilityWarnings(
        { ...DEFAULT_RETREAT_DOI_TUONG, minGiaoPham: 'ty_kheo' },
        { sanghaType: 'tang' },
      ),
    ).toEqual(['missing_giao_pham_or_ha_lap'])
  })

})
