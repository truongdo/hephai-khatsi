import { DomainError } from './errors'

/** R53: 5 failures within a 15-minute window block further attempts. */
export const VERIFICATION_MAX_FAILURES = 5
export const VERIFICATION_WINDOW_MS = 15 * 60 * 1000
export const MEMBER_SESSION_TTL_MS = 30 * 60 * 1000

export const VERIFICATION_GENERIC_ERROR = 'Thông tin nhập không đúng'
export const VERIFICATION_MULTIPLE_PHONE_ERROR =
  'Có nhiều hồ sơ cùng số điện thoại. Vui lòng liên hệ Ban Thư ký.'
export const VERIFICATION_BLOCKED_ERROR =
  'Quá nhiều lần xác minh sai. Vui lòng thử lại sau.'

export type VerificationAttemptState = {
  key: string
  failures: number
  windowStartedAt: string
  blockedUntil: string | null
}

/** Throws INVALID_STATUS when the phone is still blocked (R53). */
export function assertVerificationNotBlocked(
  attempt: VerificationAttemptState | null,
  nowIso: string,
): void {
  if (attempt?.blockedUntil && attempt.blockedUntil > nowIso) {
    throw new DomainError('INVALID_STATUS', VERIFICATION_BLOCKED_ERROR)
  }
}

/**
 * After a failed verify: bump failures in the current window, or start a new
 * window; block when the limit is hit.
 */
export function nextFailedVerificationAttempt(
  attempt: VerificationAttemptState | null,
  key: string,
  nowIso: string,
): VerificationAttemptState {
  const nowMs = Date.parse(nowIso)
  const windowFresh =
    !attempt ||
    (attempt.blockedUntil != null && attempt.blockedUntil <= nowIso) ||
    nowMs - Date.parse(attempt.windowStartedAt) >= VERIFICATION_WINDOW_MS

  if (windowFresh) {
    return {
      key,
      failures: 1,
      windowStartedAt: nowIso,
      blockedUntil: null,
    }
  }

  const failures = attempt.failures + 1
  return {
    key,
    failures,
    windowStartedAt: attempt.windowStartedAt,
    blockedUntil:
      failures >= VERIFICATION_MAX_FAILURES
        ? new Date(nowMs + VERIFICATION_WINDOW_MS).toISOString()
        : attempt.blockedUntil,
  }
}

export function memberSessionExpiresAt(nowIso: string): string {
  return new Date(Date.parse(nowIso) + MEMBER_SESSION_TTL_MS).toISOString()
}
