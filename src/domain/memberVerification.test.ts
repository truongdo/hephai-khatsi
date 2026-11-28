import { describe, expect, it } from 'vitest'
import { isDomainError } from './errors'
import {
  MEMBER_SESSION_TTL_MS,
  VERIFICATION_BLOCKED_ERROR,
  VERIFICATION_MAX_FAILURES,
  assertVerificationNotBlocked,
  memberSessionExpiresAt,
  nextFailedVerificationAttempt,
} from './memberVerification'

const NOW = '2026-07-25T03:00:00.000Z'
const KEY = '0912345678'

describe('memberVerification (R53)', () => {
  it('allows when there is no attempt row', () => {
    expect(() => assertVerificationNotBlocked(null, NOW)).not.toThrow()
  })

  it('blocks while blockedUntil is in the future', () => {
    try {
      assertVerificationNotBlocked(
        {
          key: KEY,
          failures: VERIFICATION_MAX_FAILURES,
          windowStartedAt: NOW,
          blockedUntil: '2026-07-25T03:10:00.000Z',
        },
        NOW,
      )
      expect.unreachable()
    } catch (err) {
      expect(isDomainError(err) && err.code).toBe('INVALID_STATUS')
      expect(isDomainError(err) && err.message).toBe(VERIFICATION_BLOCKED_ERROR)
    }
  })

  it('starts a fresh window after the previous one expires', () => {
    const next = nextFailedVerificationAttempt(
      {
        key: KEY,
        failures: 3,
        windowStartedAt: '2026-07-25T02:40:00.000Z',
        blockedUntil: null,
      },
      KEY,
      NOW,
    )
    expect(next).toEqual({
      key: KEY,
      failures: 1,
      windowStartedAt: NOW,
      blockedUntil: null,
    })
  })

  it('blocks on the 5th failure in the window', () => {
    let state = nextFailedVerificationAttempt(null, KEY, NOW)
    for (let i = 1; i < VERIFICATION_MAX_FAILURES; i++) {
      state = nextFailedVerificationAttempt(state, KEY, NOW)
    }
    expect(state.failures).toBe(VERIFICATION_MAX_FAILURES)
    expect(state.blockedUntil).toBe(
      new Date(Date.parse(NOW) + 15 * 60 * 1000).toISOString(),
    )
  })

  it('computes a 30-minute session expiry', () => {
    expect(memberSessionExpiresAt(NOW)).toBe(
      new Date(Date.parse(NOW) + MEMBER_SESSION_TTL_MS).toISOString(),
    )
  })
})
