import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { DomainError } from '#/domain/errors'
import { requireMemberSession } from './memberSession'
import { clearData, insertStatement } from './test/db'

beforeEach(clearData)

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

describe('requireMemberSession', () => {
  it('returns the memberId for a valid token', async () => {
    const token = 'valid-session-token'
    await insertStatement('member_sessions', {
      token_hash: await sha256Hex(token),
      member_id: 'm1',
      expires_at: '2026-07-10T01:00:00.000Z',
      created_at: '2026-07-10T00:30:00.000Z',
    }).run()

    await expect(
      requireMemberSession(
        { db: env.DB, now: '2026-07-10T00:45:00.000Z' },
        { sessionToken: token },
      ),
    ).resolves.toEqual({ memberId: 'm1' })
  })

  it('rejects a missing, unknown or expired token', async () => {
    const token = 'expired-token'
    await insertStatement('member_sessions', {
      token_hash: await sha256Hex(token),
      member_id: 'm1',
      expires_at: '2026-07-10T00:30:00.000Z',
      created_at: '2026-07-10T00:00:00.000Z',
    }).run()

    const ctx = { db: env.DB, now: '2026-07-10T00:45:00.000Z' }
    await expect(requireMemberSession(ctx, {})).rejects.toBeInstanceOf(DomainError)
    await expect(requireMemberSession(ctx, { sessionToken: 'unknown' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    })
    await expect(requireMemberSession(ctx, { sessionToken: token })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    })
  })
})
