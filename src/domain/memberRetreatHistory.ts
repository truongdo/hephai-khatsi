import type { RetreatLoai, RetreatType } from './retreat'

export type MemberRetreatHistory = {
  id: string
  memberId: string
  retreatId: string
  type: RetreatType
  loai: RetreatLoai
  name: string
  startDate: string | null
  endDate: string | null
  rate: number | null
  certificateNumber: string | null
  createdAt: string
}
