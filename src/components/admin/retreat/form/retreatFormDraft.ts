import type { Dispatch, SetStateAction } from 'react'
import {
  DEFAULT_RETREAT_CERTIFICATE,
  DEFAULT_RETREAT_DOI_TUONG,
  type Retreat,
  type RetreatType,
  type RetreatWritableFields,
} from '#/domain/retreat'
import {
  type RetreatFormErrorCode,
  type RetreatFormFieldKey,
} from '#/domain/retreatFormValidation'
import type { RetreatSession } from '#/domain/retreatSession'
import type { SessionScheduleErrorCode } from '#/domain/retreatSessionSchedule'
import { m } from '#/paraglide/messages'

export type RetreatSessionDraft = Omit<RetreatSession, 'retreatId'>

/** The whole form: writable retreat fields plus what is saved beside them. */
export type RetreatFormDraft = RetreatWritableFields & {
  type: RetreatType
  orgUnitId: string | null
  sessions: RetreatSessionDraft[]
  /** Create mode only: staff are added after the retreat exists. */
  staffEmails: string[]
}

export type SetRetreatFormDraft = Dispatch<SetStateAction<RetreatFormDraft>>

export type RetreatFormErrors = Partial<Record<RetreatFormFieldKey, string>>

export const NO_FORM_ERRORS: RetreatFormErrors = {}

export function emptyRetreatFormDraft(scope: {
  type: RetreatType
  orgUnitId: string | null
}): RetreatFormDraft {
  return {
    type: scope.type,
    orgUnitId: scope.orgUnitId,
    name: '',
    diaDiem: '',
    noiDung: '',
    loai: 'truyen_thong',
    doiTuong: { ...DEFAULT_RETREAT_DOI_TUONG },
    thoiGianBatDau: '',
    thoiGianKetThuc: '',
    dangKyMoTu: '',
    dangKyDongLuc: '',
    extraFields: [],
    quyenDangKy: 'both',
    participatingOrgUnitIds: 'all',
    certificate: { ...DEFAULT_RETREAT_CERTIFICATE },
    sessions: [],
    staffEmails: [],
  }
}

export function draftFromRetreat(
  retreat: Retreat,
  sessions: RetreatSession[],
): RetreatFormDraft {
  return {
    type: retreat.type,
    orgUnitId: retreat.orgUnitId,
    name: retreat.name,
    diaDiem: retreat.diaDiem,
    noiDung: retreat.noiDung ?? '',
    loai: retreat.loai,
    doiTuong: retreat.doiTuong,
    thoiGianBatDau: retreat.thoiGianBatDau,
    thoiGianKetThuc: retreat.thoiGianKetThuc,
    dangKyMoTu: retreat.dangKyMoTu,
    dangKyDongLuc: retreat.dangKyDongLuc,
    extraFields: retreat.extraFields,
    quyenDangKy: retreat.quyenDangKy,
    participatingOrgUnitIds: retreat.participatingOrgUnitIds,
    certificate: retreat.certificate,
    sessions: sessions.map(({ retreatId, ...session }) => session),
    staffEmails: [],
  }
}

/** The part of the draft the retreat create/update endpoints accept. */
export function writableFieldsOf(draft: RetreatFormDraft): RetreatWritableFields {
  const { type, orgUnitId, sessions, staffEmails, ...fields } = draft
  return fields
}

function errorMessage(
  field: RetreatFormFieldKey,
  code: RetreatFormErrorCode,
): string {
  switch (code) {
    case 'REQUIRED':
      return m.retreat_form_error_required()
    case 'DATE_ORDER':
      return field === 'dangKyDongLuc'
        ? m.retreat_form_error_date_order_registration()
        : m.retreat_form_error_date_order_course()
    case 'INVALID':
      return m.retreat_form_error_invalid()
    case 'SINGLE_CHOICE_OPTIONS':
      return m.retreat_form_error_single_choice_options()
    case 'CERTIFICATE_NEEDS_SESSIONS':
      return m.retreat_form_error_certificate_needs_sessions()
    case 'EXTRA_FIELD_LOCKED':
      return m.retreat_form_error_extra_field_locked()
  }
}

/** Turns `validateRetreatFormFields` codes into the Vietnamese field messages. */
export function describeFormErrors(
  errors: Partial<Record<RetreatFormFieldKey, RetreatFormErrorCode>>,
): RetreatFormErrors {
  const out: RetreatFormErrors = {}
  for (const [field, code] of Object.entries(errors) as [
    RetreatFormFieldKey,
    RetreatFormErrorCode,
  ][]) {
    out[field] = errorMessage(field, code)
  }
  return out
}

export function sessionIssueMessage(code: SessionScheduleErrorCode): string {
  switch (code) {
    case 'INVALID_DATE':
      return m.retreat_form_error_session_invalid_date()
    case 'INVALID_TIME':
      return m.retreat_form_error_session_invalid_time()
    case 'TIME_ORDER':
      return m.retreat_form_error_session_time_order()
    case 'OUTSIDE_RETREAT':
      return m.retreat_form_error_session_outside_retreat()
    case 'OVERLAP':
      return m.retreat_form_error_session_overlap()
  }
}
