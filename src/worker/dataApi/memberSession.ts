import { DomainError } from '#/domain/errors'
import type { DataContext } from './context'
import { stringField, type Body } from './input'
import { selectFirst } from './sql'

// Sessions of members signed in on the public /k pages. The client holds the
// raw token; only its SHA-256 is stored (`member_sessions.token_hash`).

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** The member a request's `sessionToken` belongs to; a missing or expired session is UNAUTHORIZED. */
export async function requireMemberSession(
  ctx: Pick<DataContext, 'db' | 'now'>,
  body: Body,
): Promise<{ memberId: string }> {
  const tokenHash = await sha256Hex(stringField(body, 'sessionToken'))
  const session = await selectFirst<{ member_id: string; expires_at: string }>(
    ctx.db,
    'SELECT member_id, expires_at FROM member_sessions WHERE token_hash = ?',
    [tokenHash],
  )
  if (!session || session.expires_at <= ctx.now) {
    throw new DomainError('UNAUTHORIZED', 'Member session is missing or expired')
  }
  return { memberId: session.member_id }
}
