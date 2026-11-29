import type { AddressValue } from './address'
import type { MemberDocuments } from './memberDocumentTypes'
import type { Member } from './types'

function hasText(value: string | undefined | null): boolean {
  return Boolean(value && value.trim())
}

function addressReady(
  value: AddressValue | string | undefined,
  options?: { lineRequired?: boolean; cityOnly?: boolean },
): boolean {
  if (value == null) return false
  if (typeof value === 'string') return hasText(value)
  if (!hasText(value.cityCode) && !hasText(value.cityName)) return false
  if (!options?.cityOnly && !hasText(value.wardCode)) return false
  if (options?.lineRequired && !hasText(value.line)) return false
  return true
}

function hasCccdDocs(documents: MemberDocuments | undefined): boolean {
  return Boolean(documents?.cccd?.frontPath && documents?.cccd?.backPath)
}

function familyPersonReady(person: { hoTen?: string; namSinh?: string; ngheNghiep?: string; noiO?: string } | undefined): boolean {
  if (!person) return false
  return (
    hasText(person.hoTen) &&
    hasText(person.namSinh) &&
    hasText(person.ngheNghiep) &&
    hasText(person.noiO)
  )
}

/**
 * Whether a stored member record has the same required fields as the filler
 * form (5.7: show "Hoàn thiện hồ sơ" when incomplete).
 */
export function memberProfileReadyForRegistration(member: Member): boolean {
  if (!hasText(member.cccd)) return false
  if (!hasText(member.theDanh) || !hasText(member.phapDanh)) return false
  if (!hasText(member.ngaySinh)) return false
  if (!hasText(member.dienThoai)) return false
  if (!hasText(member.email)) return false
  if (!hasText(member.ngayXuatGia) || !hasText(member.hienTuHoc) || !hasText(member.bonSu)) {
    return false
  }
  if (!member.photoPath) return false
  if (!addressReady(member.noiSinh, { cityOnly: true })) return false
  if (!addressReady(member.diaChiThuongTru)) return false
  if (!addressReady(member.noiXuatGia, { lineRequired: true })) return false
  if (!hasCccdDocs(member.documents)) return false
  if (!familyPersonReady(member.giaDinh?.cha) || !familyPersonReady(member.giaDinh?.me)) {
    return false
  }
  if (!hasText(member.giaoPhamGiaoHoi?.rank) || !hasText(member.giaoPhamHePhai?.rank)) {
    return false
  }
  return true
}
