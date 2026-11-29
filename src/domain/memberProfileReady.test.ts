import { describe, expect, it } from 'vitest'
import { memberDraft } from './authz/testFixtures'
import { memberProfileReadyForRegistration } from './memberProfileReady'
import type { Member } from './types'

const readyAddress = {
  cityCode: '01',
  cityName: 'HN',
  wardCode: '001',
  wardName: 'W',
  line: '1',
}

function readyMember(overrides: Partial<Member> = {}): Member {
  return memberDraft({
    theDanh: 'Nguyen Van A',
    phapDanh: 'Giac A',
    ngaySinh: '1990-01-15',
    dienThoai: '0912345678',
    email: 'a@example.com',
    ngayXuatGia: '2010-01-01',
    hienTuHoc: 'TX',
    bonSu: 'HT',
    photoPath: 'members/x/photo.jpg',
    noiSinh: { ...readyAddress, line: undefined },
    diaChiThuongTru: readyAddress,
    noiXuatGia: readyAddress,
    documents: { cccd: { frontPath: 'f.pdf', backPath: 'b.pdf' } },
    giaDinh: {
      cha: { hoTen: 'Cha', namSinh: '1960', ngheNghiep: 'N', noiO: 'X' },
      me: { hoTen: 'Me', namSinh: '1962', ngheNghiep: 'N', noiO: 'X' },
    },
    giaoPhamGiaoHoi: { rank: 'ty_kheo' },
    giaoPhamHePhai: { rank: 'ty_kheo' },
    ...overrides,
  })
}

describe('memberProfileReadyForRegistration', () => {
  it('accepts a complete member', () => {
    expect(memberProfileReadyForRegistration(readyMember())).toBe(true)
  })

  it('rejects when required fields are missing', () => {
    expect(memberProfileReadyForRegistration(readyMember({ photoPath: null }))).toBe(false)
    expect(memberProfileReadyForRegistration(readyMember({ email: '' }))).toBe(false)
    expect(memberProfileReadyForRegistration(readyMember({ documents: {} }))).toBe(false)
  })
})
