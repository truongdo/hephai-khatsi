import { describe, expect, it } from 'vitest'
import {
  buildAnswersSheet,
  buildAttendeesSheet,
  buildByOrgSheets,
  buildByRoomSheet,
  buildLodgingSheet,
  buildRetreatExportFilename,
  filterExportAttendees,
  isApprovedOrOfficial,
  sortExportAttendees,
  type RetreatExportAttendee,
} from '#/domain/retreatExport'
import type { RetreatExtraField } from '#/domain/retreat'

function attendee(overrides: Partial<RetreatExportAttendee> & Pick<RetreatExportAttendee, 'registrationId'>): RetreatExportAttendee {
  const member = overrides.member
  return {
    orgUnitId: 'gd-i',
    orgUnitName: 'Giáo đoàn I',
    orgUnitSortOrder: 1,
    status: 'approved',
    participation: null,
    room: null,
    extraAnswers: {},
    ...overrides,
    member: {
      id: 'm1',
      phapDanh: 'Giác A',
      theDanh: 'Nguyễn A',
      sanghaType: 'tang',
      giaoPhamHePhaiRank: 'ty_kheo',
      thoGioiTyKheoYear: 2010,
      haLap: 10,
      sapXepHaLap: '04|2010-01-01|2010-01-01',
      ngaySinh: '1980-05-01',
      dienThoai: '0901000001',
      cccd: '001122334455',
      cccdMeta: { ngayCap: '2015-01-02', noiCap: 'Hà Nội' },
      diaChiThuongTru: 'Ấp 1',
      templeName: 'Tịnh xá A',
      ...member,
    },
  }
}

/** Sample covering AC25: many ranks, missing thọ giới year, equal hạ lạp. */
function sampleAttendees(): RetreatExportAttendee[] {
  return [
    attendee({
      registrationId: 'r-ni-su',
      orgUnitId: 'gd-ii',
      orgUnitName: 'Giáo đoàn II',
      orgUnitSortOrder: 2,
      room: 'B2',
      member: {
        id: 'm-ni',
        phapDanh: 'Diêu Hạnh',
        theDanh: 'Trần B',
        sanghaType: 'ni',
        giaoPhamHePhaiRank: 'ni_su',
        thoGioiTyKheoYear: 2005,
        haLap: 20,
        sapXepHaLap: '03|2005-04-08|2005-04-15',
        ngaySinh: '1975-03-12',
        dienThoai: '0902000002',
        cccd: '079123456789',
        cccdMeta: { ngayCap: '2021-05-01', noiCap: 'Cục CS' },
        diaChiThuongTru: {
          cityCode: '79',
          cityName: 'TP.HCM',
          wardCode: '26734',
          wardName: 'Bến Thành',
          line: '12 Lê Lợi',
        },
        templeName: 'Ngọc Phương',
      },
    }),
    attendee({
      registrationId: 'r-tt',
      orgUnitId: 'gd-i',
      orgUnitName: 'Giáo đoàn I',
      orgUnitSortOrder: 1,
      room: 'A1',
      member: {
        id: 'm-tt',
        phapDanh: 'Giác Hạnh',
        theDanh: 'Trần Văn B',
        sanghaType: 'tang',
        giaoPhamHePhaiRank: 'thuong_toa',
        thoGioiTyKheoYear: 1990,
        haLap: 34,
        sapXepHaLap: '02|1990-01-01|1990-01-01',
        ngaySinh: '1970-03-12',
        dienThoai: '0912345455',
        cccd: '079000000123',
        cccdMeta: { ngayCap: '2010-01-01', noiCap: 'CA' },
        diaChiThuongTru: 'Long An',
        templeName: 'Minh Đăng Quang',
      },
    }),
    attendee({
      registrationId: 'r-equal-a',
      orgUnitId: 'gd-i',
      orgUnitName: 'Giáo đoàn I',
      orgUnitSortOrder: 1,
      room: 'A1',
      member: {
        id: 'm-eq-a',
        phapDanh: 'Giác An',
        theDanh: 'Lê A',
        sanghaType: 'tang',
        giaoPhamHePhaiRank: 'ty_kheo',
        thoGioiTyKheoYear: 2010,
        haLap: 12,
        sapXepHaLap: '04|2010-06-01|2010-06-01',
        ngaySinh: '1988-01-01',
        dienThoai: null,
        cccd: '111',
        cccdMeta: null,
        diaChiThuongTru: null,
        templeName: null,
      },
    }),
    attendee({
      registrationId: 'r-equal-b',
      orgUnitId: 'gd-i',
      orgUnitName: 'Giáo đoàn I',
      orgUnitSortOrder: 1,
      room: null,
      member: {
        id: 'm-eq-b',
        phapDanh: 'Giác Bình',
        theDanh: 'Lê B',
        sanghaType: 'tang',
        giaoPhamHePhaiRank: 'ty_kheo',
        thoGioiTyKheoYear: 2010,
        haLap: 12,
        sapXepHaLap: '04|2010-06-01|2010-06-01',
        ngaySinh: '1989-01-01',
        dienThoai: null,
        cccd: '222',
        cccdMeta: null,
        diaChiThuongTru: null,
        templeName: null,
      },
    }),
    attendee({
      registrationId: 'r-missing-year',
      orgUnitId: 'gd-i',
      orgUnitName: 'Giáo đoàn I',
      orgUnitSortOrder: 1,
      status: 'pending',
      room: null,
      member: {
        id: 'm-miss',
        phapDanh: 'Giác C',
        theDanh: 'Phạm C',
        sanghaType: 'tang',
        giaoPhamHePhaiRank: 'sa_di',
        thoGioiTyKheoYear: null,
        haLap: 2,
        sapXepHaLap: null,
        ngaySinh: '2000-01-01',
        dienThoai: '0903',
        cccd: '333',
        cccdMeta: null,
        diaChiThuongTru: null,
        templeName: null,
      },
    }),
  ]
}

describe('isApprovedOrOfficial / filterExportAttendees', () => {
  it('keeps approved and official, drops pending and withdrawn', () => {
    expect(isApprovedOrOfficial({ status: 'approved', participation: null })).toBe(true)
    expect(isApprovedOrOfficial({ status: 'approved', participation: 'official' })).toBe(true)
    expect(isApprovedOrOfficial({ status: 'pending', participation: null })).toBe(false)
    expect(isApprovedOrOfficial({ status: 'approved', participation: 'withdrawn' })).toBe(false)
    const rows = sampleAttendees()
    expect(filterExportAttendees(rows, 'approved_or_official').map((r) => r.registrationId)).toEqual([
      'r-ni-su',
      'r-tt',
      'r-equal-a',
      'r-equal-b',
    ])
    expect(filterExportAttendees(rows, 'all')).toHaveLength(5)
  })
})

describe('sortExportAttendees (R24 / AC25)', () => {
  it('orders by org → rank → thọ giới year → hạ lạp → pháp danh; missing year last in rank', () => {
    const sorted = sortExportAttendees(sampleAttendees(), 'he_phai')
    expect(sorted.map((r) => r.registrationId)).toEqual([
      'r-tt',
      'r-equal-a',
      'r-equal-b',
      'r-missing-year',
      'r-ni-su',
    ])
  })

  it('skips org order for giao_doan retreats', () => {
    const rows = [
      attendee({
        registrationId: 'later-org',
        orgUnitId: 'gd-ii',
        orgUnitName: 'II',
        orgUnitSortOrder: 9,
        member: {
          id: 'm2',
          phapDanh: 'AAA',
          theDanh: null,
          sanghaType: 'tang',
          giaoPhamHePhaiRank: 'thuong_toa',
          thoGioiTyKheoYear: 1980,
          haLap: 40,
          sapXepHaLap: '01|1980-01-01|1980-01-01',
          ngaySinh: null,
          dienThoai: null,
          cccd: null,
          cccdMeta: null,
          diaChiThuongTru: null,
          templeName: null,
        },
      }),
      attendee({
        registrationId: 'early-org',
        orgUnitId: 'gd-i',
        orgUnitName: 'I',
        orgUnitSortOrder: 1,
        member: {
          id: 'm1',
          phapDanh: 'ZZZ',
          theDanh: null,
          sanghaType: 'tang',
          giaoPhamHePhaiRank: 'sa_di',
          thoGioiTyKheoYear: null,
          haLap: 1,
          sapXepHaLap: null,
          ngaySinh: null,
          dienThoai: null,
          cccd: null,
          cccdMeta: null,
          diaChiThuongTru: null,
          templeName: null,
        },
      }),
    ]
    expect(sortExportAttendees(rows, 'giao_doan').map((r) => r.registrationId)).toEqual([
      'later-org',
      'early-org',
    ])
  })
})

describe('buildAttendeesSheet (R26)', () => {
  it('emits the R26 columns in order with STT', () => {
    const sorted = sortExportAttendees(
      filterExportAttendees(sampleAttendees(), 'approved_or_official'),
      'he_phai',
    )
    const sheet = buildAttendeesSheet(sorted)
    expect(sheet[0]?.[0]).toBe('STT')
    expect(sheet[0]?.slice(0, 4)).toEqual(['STT', 'Giáo đoàn', 'Danh xưng + Pháp danh', 'Thế danh'])
    expect(sheet[1]?.[0]).toBe(1)
    expect(sheet[1]?.[1]).toBe('Giáo đoàn I')
    expect(String(sheet[1]?.[2])).toContain('Giác Hạnh')
    expect(sheet).toHaveLength(5)
  })
})

describe('buildByOrgSheets (R27)', () => {
  it('makes one sheet per Giáo đoàn in sort_order', () => {
    const sorted = sortExportAttendees(
      filterExportAttendees(sampleAttendees(), 'approved_or_official'),
      'he_phai',
    )
    const sheets = buildByOrgSheets(sorted)
    expect(sheets.map((s) => s.name)).toEqual(['Giáo đoàn I', 'Giáo đoàn II'])
    expect(sheets[0]?.rows.length).toBe(4) // header + 3
    expect(sheets[1]?.rows.length).toBe(2)
  })
})

describe('buildLodgingSheet (R28)', () => {
  it('includes CCCD meta, address and optional Ngày đến', () => {
    const fields: RetreatExtraField[] = [
      { key: 'arrival', label: 'Ngày đến', kind: 'date', required: true },
    ]
    const row = attendee({
      registrationId: 'r1',
      extraAnswers: { arrival: '2027-01-04' },
      member: {
        id: 'm1',
        phapDanh: 'Giác Hạnh',
        theDanh: 'Trần Văn B',
        sanghaType: 'tang',
        giaoPhamHePhaiRank: 'thuong_toa',
        thoGioiTyKheoYear: 1990,
        haLap: 34,
        sapXepHaLap: '02|1990-01-01|1990-01-01',
        ngaySinh: '1970-03-12',
        dienThoai: null,
        cccd: '079',
        cccdMeta: { ngayCap: '2010-01-01', noiCap: 'CA' },
        diaChiThuongTru: {
          cityCode: '79',
          cityName: 'TP.HCM',
          wardCode: '26734',
          wardName: 'Bến Thành',
          line: '12 Lê Lợi',
        },
        templeName: null,
      },
    })
    const sheet = buildLodgingSheet([row], fields)
    expect(sheet[0]?.at(-1)).toBe('Ngày đến')
    expect(sheet[1]).toEqual([
      1,
      'Trần Văn B',
      'Giác Hạnh',
      '12-03-1970',
      'Nam',
      '079',
      '01-01-2010',
      'CA',
      '12 Lê Lợi, Bến Thành, TP.HCM',
      '',
      '04-01-2027',
    ])
  })
})

describe('buildByRoomSheet (R29)', () => {
  it('groups by room then puts empty rooms last', () => {
    const sorted = filterExportAttendees(sampleAttendees(), 'approved_or_official')
    const sheet = buildByRoomSheet(sorted, 'he_phai')
    const rooms = sheet.slice(1).map((row) => row[10])
    expect(rooms.filter((r) => r === 'A1').length).toBe(2)
    expect(rooms[rooms.length - 1]).toBe('')
  })
})

describe('buildAnswersSheet (R30)', () => {
  it('appends extra-field columns after R26', () => {
    const fields: RetreatExtraField[] = [
      { key: 'xe', label: 'Phương tiện', kind: 'single_choice', required: true, options: ['Xe'] },
      { key: 'note', label: 'Ghi chú', kind: 'short_text', required: false },
    ]
    const row = attendee({
      registrationId: 'r1',
      extraAnswers: { xe: 'Xe khách', note: 'OK' },
    })
    const sheet = buildAnswersSheet([row], fields)
    expect(sheet[0]?.at(-2)).toBe('Phương tiện')
    expect(sheet[0]?.at(-1)).toBe('Ghi chú')
    expect(sheet[1]?.at(-2)).toBe('Xe khách')
    expect(sheet[1]?.at(-1)).toBe('OK')
  })
})

describe('buildRetreatExportFilename', () => {
  it('joins retreat name, list type and date', () => {
    expect(buildRetreatExportFilename('Khoá tu Truyền thống 2027', 'attendees', new Date(2026, 10, 29))).toBe(
      'Khoá-tu-Truyền-thống-2027-danh-sach-tham-du-2026-11-29.xlsx',
    )
  })
})
