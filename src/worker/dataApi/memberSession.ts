import { DomainError } from '#/domain/errors'
import { memberSessionExpiresAt } from '#/domain/memberVerification'
import type { DataContext } from './context'
import { stringField, type Body } from './input'
import { insertStatement, runBatch, selectFirst } from './sql'

// Sessions of members signed in on the public /k pages. The client holds the
// raw token; only its SHA-256 is stored (`member_sessions.token_hash`).

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function newSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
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

/** Build the insert for a new 30-minute session (caller runs it in its batch). */
export async function prepareMemberSession(
  ctx: Pick<DataContext, 'db' | 'now'>,
  memberId: string,
): Promise<{ sessionToken: string; expiresAt: string; statement: D1PreparedStatement }> {
  const sessionToken = newSessionToken()
  const tokenHash = await sha256Hex(sessionToken)
  const expiresAt = memberSessionExpiresAt(ctx.now)
  return {
    sessionToken,
    expiresAt,
    statement: insertStatement(ctx.db, 'member_sessions', {
      token_hash: tokenHash,
      member_id: memberId,
      expires_at: expiresAt,
      created_at: ctx.now,
    }),
  }
}

/** Issue a new 30-minute session for `memberId`; returns the raw token + expiry. */
export async function createMemberSession(
  ctx: Pick<DataContext, 'db' | 'now'>,
  memberId: string,
): Promise<{ sessionToken: string; expiresAt: string }> {
  const prepared = await prepareMemberSession(ctx, memberId)
  await runBatch(ctx.db, [prepared.statement])
  return { sessionToken: prepared.sessionToken, expiresAt: prepared.expiresAt }
}

/** Delete the session for `sessionToken` (no-op when missing). */
export async function endMemberSession(
  ctx: Pick<DataContext, 'db'>,
  body: Body,
): Promise<void> {
  const tokenHash = await sha256Hex(stringField(body, 'sessionToken'))
  await ctx.db.prepare('DELETE FROM member_sessions WHERE token_hash = ?').bind(tokenHash).run()
}
