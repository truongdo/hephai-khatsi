export type RetreatCertificateRecord = {
  number: string
  retreatId: string
  registrationId: string
  memberId: string
  issuedAt: string
  /** PDF / lookup snapshot — no SĐT / CCCD / ngày sinh. */
  data: Record<string, unknown>
}
