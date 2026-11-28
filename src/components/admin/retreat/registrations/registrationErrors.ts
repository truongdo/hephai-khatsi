import { isDomainError } from '#/domain/errors'
import { m } from '#/paraglide/messages'

/** A short message in the user's language for a failed registration action. */
export function registrationErrorMessage(error: unknown): string {
  if (!isDomainError(error)) return m.retreat_review_error_generic()
  switch (error.code) {
    case 'ALREADY_EXISTS':
      return m.retreat_review_error_duplicate()
    case 'INVALID_STATUS':
      return m.retreat_review_error_locked()
    case 'INVALID_INPUT':
      return m.retreat_review_error_invalid()
    case 'FORBIDDEN':
    case 'UNAUTHORIZED':
      return m.retreat_review_error_forbidden()
    case 'CONFLICT':
      return m.retreat_review_error_conflict()
    default:
      return m.retreat_review_error_generic()
  }
}
