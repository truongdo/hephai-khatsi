import { describe, expect, it } from 'vitest'
import { m } from '#/paraglide/messages'
import { DomainError } from '#/domain/errors'
import { registrationErrorMessage } from './registrationErrors'

describe('registrationErrorMessage', () => {
  it('names the lock, the duplicate and the permission failures', () => {
    expect(registrationErrorMessage(new DomainError('INVALID_STATUS', 'x'))).toBe(
      m.retreat_review_error_locked(),
    )
    expect(registrationErrorMessage(new DomainError('ALREADY_EXISTS', 'x'))).toBe(
      m.retreat_review_error_duplicate(),
    )
    expect(registrationErrorMessage(new DomainError('FORBIDDEN', 'x'))).toBe(
      m.retreat_review_error_forbidden(),
    )
  })

  it('falls back to a generic message and never shows the raw one', () => {
    expect(registrationErrorMessage(new Error('boom'))).toBe(m.retreat_review_error_generic())
    expect(registrationErrorMessage(new DomainError('NOT_FOUND', 'secret'))).toBe(
      m.retreat_review_error_generic(),
    )
  })
})
