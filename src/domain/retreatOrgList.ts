export type OrgListStatus = 'chua_gui' | 'da_gui' | 'da_nhan' | 'da_tra_lai'

export type RetreatOrgList = {
  retreatId: string
  orgUnitId: string
  status: OrgListStatus
  sentBy: string | null
  sentAt: string | null
  approvedCount: number | null
  returnNote: string | null
  decidedBy: string | null
  decidedAt: string | null
}
