import { DomainError } from './errors'
import type { OrgListStatus } from './retreatOrgList'
import type { Retreat, RetreatExtraField } from './retreat'
import {
  assertQuyenAllows,
  assertRegistrationOpen,
  type RegisteredVia,
  type RetreatRegistration,
} from './retreatRegistration'
import type { Member } from './types'

export type AssertCanRegisterInput = {
  retreat: Retreat
  member: Pick<Member, 'orgUnitId'>
  orgListStatus: OrgListStatus | null
  existing: Pick<RetreatRegistration, 'status'> | null
  via: RegisteredVia
  nowIso: string
}

/**
 * R8–R10, R12, AC9, AC10, AC14. Distinct DomainError messages per reason.
 */
export function assertCanRegister(input: AssertCanRegisterInput): void {
  const { retreat, member, orgListStatus, existing, via, nowIso } = input

  if (existing && existing.status !== 'cancelled') {
    throw new DomainError('ALREADY_EXISTS', 'Member is already registered for this retreat')
  }

  assertRegistrationOpen(retreat, nowIso)
  assertQuyenAllows(retreat.quyenDangKy, via)

  if (retreat.type === 'giao_doan') {
    if (retreat.orgUnitId == null || member.orgUnitId !== retreat.orgUnitId) {
      throw new DomainError('FORBIDDEN', 'Member org unit is outside this giao doan retreat')
    }
  } else {
    const allowed = retreat.participatingOrgUnitIds
    if (allowed !== 'all' && !allowed.includes(member.orgUnitId)) {
      throw new DomainError('FORBIDDEN', 'Member org unit is not invited to this he phai retreat')
    }
  }

  if (orgListStatus === 'da_gui' || orgListStatus === 'da_nhan') {
    throw new DomainError(
      'INVALID_STATUS',
      'Org list already sent; new registrations are closed for this org unit',
    )
  }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/**
 * R13: required answers present and typed correctly (number / date / boolean /
 * single_choice options).
 */
export function validateExtraAnswers(
  fields: RetreatExtraField[],
  answers: Record<string, string | number | boolean>,
): void {
  for (const field of fields) {
    const raw = answers[field.key]
    const missing =
      raw === undefined ||
      raw === null ||
      raw === '' ||
      (typeof raw === 'string' && !raw.trim())

    if (field.required && missing) {
      throw new DomainError('INVALID_INPUT', `Missing required answer: ${field.key}`)
    }
    if (missing) continue

    switch (field.kind) {
      case 'number': {
        const n = typeof raw === 'number' ? raw : Number(raw)
        if (!Number.isFinite(n)) {
          throw new DomainError('INVALID_INPUT', `Answer must be a number: ${field.key}`)
        }
        break
      }
      case 'date': {
        if (typeof raw !== 'string' || !DATE_RE.test(raw)) {
          throw new DomainError('INVALID_INPUT', `Answer must be a date YYYY-MM-DD: ${field.key}`)
        }
        break
      }
      case 'boolean': {
        if (typeof raw !== 'boolean' && raw !== 'true' && raw !== 'false') {
          throw new DomainError('INVALID_INPUT', `Answer must be boolean: ${field.key}`)
        }
        break
      }
      case 'single_choice': {
        if (typeof raw !== 'string' || !(field.options ?? []).includes(raw)) {
          throw new DomainError('INVALID_INPUT', `Answer not in options: ${field.key}`)
        }
        break
      }
      case 'short_text':
      case 'paragraph':
        if (typeof raw !== 'string') {
          throw new DomainError('INVALID_INPUT', `Answer must be text: ${field.key}`)
        }
        break
    }
  }
}
