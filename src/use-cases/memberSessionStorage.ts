import type { MemberSessionGrant } from '#/repositories/publicRetreatRepo'

// The verified member session of the public portal (/k). Per tab on purpose:
// closing the tab signs the member out.

export const MEMBER_SESSION_KEY = 'hephai.memberSession'

export type StoredMemberSession = MemberSessionGrant

function isStoredMemberSession(value: unknown): value is StoredMemberSession {
  if (typeof value !== 'object' || value === null) return false
  const { sessionToken, expiresAt, memberId } = value as Record<string, unknown>
  return (
    typeof sessionToken === 'string' &&
    typeof expiresAt === 'string' &&
    typeof memberId === 'string'
  )
}

export function clearMemberSession(): void {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.removeItem(MEMBER_SESSION_KEY)
}

export function setMemberSession(session: StoredMemberSession): void {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.setItem(MEMBER_SESSION_KEY, JSON.stringify(session))
}

/** The stored session, or null when missing, malformed or expired (dropped). */
export function getMemberSession(nowMs: number = Date.now()): StoredMemberSession | null {
  if (typeof sessionStorage === 'undefined') return null
  const raw = sessionStorage.getItem(MEMBER_SESSION_KEY)
  if (raw === null) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    parsed = null
  }
  if (!isStoredMemberSession(parsed) || Date.parse(parsed.expiresAt) <= nowMs) {
    clearMemberSession()
    return null
  }
  return parsed
}
