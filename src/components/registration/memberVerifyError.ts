import { isDomainError } from '#/domain/errors'
import {
  VERIFICATION_MULTIPLE_PHONE_ERROR,
} from '#/domain/memberVerification'
import { m } from '#/paraglide/messages'

/**
 * User-facing text for a failed phone / CCCD / ngày sinh check. Wrong
 * identity stays one generic message so the form never says which field failed.
 */
export function memberVerifyErrorMessage(err: unknown): string {
  if (!isDomainError(err)) return m.retreat_portal_error_generic()
  switch (err.code) {
    case 'INVALID_STATUS':
      return m.retreat_portal_error_rate_limited()
    case 'INVALID_INPUT':
      return err.message === VERIFICATION_MULTIPLE_PHONE_ERROR
        ? m.retreat_portal_error_multiple_phone()
        : m.retreat_portal_error_identity()
    default:
      return m.retreat_portal_error_generic()
  }
}
