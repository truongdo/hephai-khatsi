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
  version: number
}

/** Effective status when no `retreat_org_lists` row exists yet. */
export function effectiveOrgListStatus(status: OrgListStatus | null | undefined): OrgListStatus {
  return status ?? 'chua_gui'
}
