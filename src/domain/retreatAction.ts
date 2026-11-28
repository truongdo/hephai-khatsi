export type RetreatActionKind =
  | 'send'
  | 'accept'
  | 'return'
  | 'finalize'
  | 'withdraw'
  | 'reissue_qr'
  | 'attendance_edit'
  | 'finish'
  | 'cancel_registration'

export type RetreatAction = {
  id: string
  retreatId: string
  orgUnitId: string | null
  action: RetreatActionKind
  actor: string
  at: string
  note: string | null
  data: Record<string, unknown> | null
}
