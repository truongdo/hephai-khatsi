import { describe, expect, it } from 'vitest'
import { retreatCardQrPayload } from './retreatCard'
import { toRetreatCardPdfViewModel } from './retreatCardPdfViewModel'
import type { RetreatCardAttendee, RetreatCardListMeta } from './retreatCard'

describe('retreatCardQrPayload', () => {
  it('is the raw qr_token string (phase 8 scans that exact value)', () => {
    expect(retreatCardQrPayload('abc123token')).toBe('abc123token')
  })
})

describe('toRetreatCardPdfViewModel', () => {
  const retreat: RetreatCardListMeta = {
    id: 'r1',
    name: 'Khoa Tu Mau',
    type: 'giao_doan',
    status: 'finalized',
    thoiGianBatDau: '2026-08-01',
    thoiGianKetThuc: '2026-08-05',
    diaDiem: 'Tinh xa Trung Tam',
  }

  const attendee: RetreatCardAttendee = {
    registrationId: 'reg-1',
    orgUnitId: 'gd-i',
    orgUnitName: 'Giao doan I',
    room: 'P.12',
    qrToken: 'token-xyz',
    version: 2,
    member: {
      id: 'm1',
      phapDanh: 'Tinh Tue',
      theDanh: 'Nguyen Van A',
      sanghaType: 'tang',
      giaoPhamHePhaiRank: 'ty_kheo',
      photoPath: 'members/m1/photo.jpg',
    },
  }

  it('maps retreat and member fields for the PDF card', () => {
    const view = toRetreatCardPdfViewModel(retreat, attendee)
    expect(view.retreatName).toBe('Khoa Tu Mau')
    expect(view.dateRange).toBe('01/08/2026 – 05/08/2026')
    expect(view.diaDiem).toBe('Tinh xa Trung Tam')
    expect(view.theDanh).toBe('Nguyen Van A')
    expect(view.orgUnitName).toBe('Giao doan I')
    expect(view.room).toBe('P.12')
    expect(view.qrToken).toBe('token-xyz')
    expect(view.photoPath).toBe('members/m1/photo.jpg')
    expect(view.danhXungPhapDanh).toContain('Tinh Tue')
  })

  it('shows stored ISO instants as GMT+7 calendar days', () => {
    const view = toRetreatCardPdfViewModel(
      {
        ...retreat,
        thoiGianBatDau: '2026-11-28T17:00:00.000Z',
        thoiGianKetThuc: '2026-12-01T16:59:59.000Z',
      },
      attendee,
    )
    expect(view.dateRange).toBe('29/11/2026 – 01/12/2026')
  })
})
