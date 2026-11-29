import { isDomainError } from '#/domain/errors'
import type { RetreatActionKind } from '#/domain/retreatAction'
import type { OrgListStatus } from '#/domain/retreatOrgList'
import type { SendBlockReason } from '#/domain/retreatOrgListAccess'
import { m } from '#/paraglide/messages'

export const ORG_LIST_STATUS_COLOR: Record<OrgListStatus, string> = {
  chua_gui: 'gray',
  da_gui: 'saffron',
  da_nhan: 'teal',
  da_tra_lai: 'clay',
}

export function orgListStatusLabel(status: OrgListStatus): string {
  switch (status) {
    case 'chua_gui':
      return m.retreat_orglist_status_chua_gui()
    case 'da_gui':
      return m.retreat_orglist_status_da_gui()
    case 'da_nhan':
      return m.retreat_orglist_status_da_nhan()
    case 'da_tra_lai':
      return m.retreat_orglist_status_da_tra_lai()
  }
}

export function sendBlockLabel(reason: SendBlockReason): string {
  switch (reason) {
    case 'not_closed':
      return m.retreat_orglist_block_not_closed()
    case 'no_registrations':
      return m.retreat_orglist_block_no_registrations()
    case 'pending':
      return m.retreat_orglist_block_pending()
  }
}

export function retreatActionLabel(action: RetreatActionKind): string {
  switch (action) {
    case 'send':
      return m.retreat_orglist_action_send()
    case 'accept':
      return m.retreat_orglist_action_accept()
    case 'return':
      return m.retreat_orglist_action_return()
    case 'finalize':
      return m.retreat_orglist_action_finalize()
    case 'withdraw':
      return m.retreat_orglist_action_withdraw()
    case 'reissue_qr':
      return m.retreat_orglist_action_reissue_qr()
    case 'attendance_edit':
      return m.retreat_orglist_action_attendance_edit()
    case 'finish':
      return m.retreat_orglist_action_finish()
    case 'cancel_registration':
      return m.retreat_orglist_action_cancel_registration()
  }
}

/** A short message in the user's language for a failed org list, finalize or room action. */
export function orgListErrorMessage(error: unknown): string {
  if (!isDomainError(error)) return m.retreat_review_error_generic()
  switch (error.code) {
    case 'INVALID_STATUS':
      return m.retreat_orglist_error_status()
    case 'FORBIDDEN':
    case 'UNAUTHORIZED':
      return m.retreat_review_error_forbidden()
    case 'CONFLICT':
      return m.retreat_review_error_conflict()
    default:
      return m.retreat_review_error_generic()
  }
}
