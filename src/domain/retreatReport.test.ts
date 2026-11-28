import { describe, expect, it } from 'vitest'
import {
  buildRetreatReportFilename,
  buildRetreatReportSheets,
  type RetreatReportMeta,
  type RetreatReportSummary,
} from './retreatReport'

const meta: RetreatReportMeta = {
  name: 'Khoa A',
  type: 'he_phai',
  loai: 'khac',
  diaDiem: 'TX',
  startDate: '2026-07-01',
  endDate: '2026-07-05',
  code: 'abc1',
}

const summary: RetreatReportSummary = {
  registeredCount: 10,
  approvedCount: 8,
  officialCount: 5,
  presentCount: 4,
  passedCount: 3,
  certificateCount: 2,
  averageRate: 0.85,
  orgs: [
    {
      orgUnitId: 'gd-i',
      orgUnitName: 'GD I',
      orgUnitSortOrder: 1,
      registeredCount: 6,
      approvedCount: 5,
      officialCount: 3,
      presentCount: 2,
      passedCount: 2,
      certificateCount: 1,
      averageRate: 0.9,
    },
  ],
  sessions: [
    {
      sessionId: 's1',
      date: '2026-07-01',
      buoi: 'sang',
      startTime: '08:00',
      endTime: '11:00',
      noiDung: 'Khai mac',
      presentCount: 4,
      officialCount: 5,
      rate: 0.8,
    },
  ],
  members: [
    {
      registrationId: 'r1',
      orgUnitName: 'GD I',
      phapDanh: 'Tue',
      theDanh: 'A',
      participation: 'completed',
      presentBySession: { s1: true },
      presentCount: 1,
      elapsedSessionCount: 1,
      rate: 1,
      certificateNumber: 'KT-2026-abc1-0001',
    },
  ],
}

describe('buildRetreatReportSheets', () => {
  it('builds the four R50 sheets with numbers matching the summary (AC40)', () => {
    const sheets = buildRetreatReportSheets(meta, summary)
    expect(sheets.map((s) => s.name)).toEqual([
      'Tổng quan',
      'Theo Giáo đoàn',
      'Theo buổi',
      'Theo thành viên',
    ])

    const overview = sheets[0]!.rows
    expect(overview).toContainEqual(['Đăng ký', 10])
    expect(overview).toContainEqual(['Được duyệt', 8])
    expect(overview).toContainEqual(['Chính thức', 5])
    expect(overview).toContainEqual(['Có mặt (≥ 1 buổi)', 4])
    expect(overview).toContainEqual(['Đạt / hoàn thành', 3])
    expect(overview).toContainEqual(['Được cấp chứng nhận', 2])
    expect(overview).toContainEqual(['Tỷ lệ trung bình (%)', 85])

    expect(sheets[1]!.rows[1]).toEqual(['GD I', 6, 5, 3, 2, 2, 1, 90])
    expect(sheets[2]!.rows[1]).toEqual([
      '2026-07-01',
      'sang',
      '08:00',
      '11:00',
      'Khai mac',
      4,
      5,
      80,
    ])
    expect(sheets[3]!.rows[1]).toEqual([
      'Tue',
      'A',
      'GD I',
      1,
      1,
      1,
      100,
      'Hoàn thành',
      'KT-2026-abc1-0001',
    ])
  })
})

describe('buildRetreatReportFilename', () => {
  it('includes a safe retreat name and date', () => {
    expect(buildRetreatReportFilename('Khoa / A', new Date('2026-07-25T00:00:00.000Z'))).toBe(
      'bao-cao-tong-ket-Khoa _ A-2026-07-25.xlsx',
    )
  })
})
