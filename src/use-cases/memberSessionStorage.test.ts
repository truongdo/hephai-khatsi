import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearMemberSession,
  getMemberSession,
  MEMBER_SESSION_KEY,
  setMemberSession,
} from './memberSessionStorage'

const NOW = Date.parse('2026-11-29T00:00:00.000Z')
const session = {
  sessionToken: 'tok',
  expiresAt: '2026-11-29T01:00:00.000Z',
  memberId: 'm1',
}

function stubSessionStorage(): Map<string, string> {
  const data = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  })
  return data
}

describe('memberSessionStorage', () => {
  let data: Map<string, string>

  beforeEach(() => {
    data = stubSessionStorage()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('stores and reads a session', () => {
    setMemberSession(session)

    expect(data.has(MEMBER_SESSION_KEY)).toBe(true)
    expect(getMemberSession(NOW)).toEqual(session)
  })

  it('returns null when nothing is stored', () => {
    expect(getMemberSession(NOW)).toBeNull()
  })

  it('treats an expired session as missing and drops it', () => {
    setMemberSession(session)

    expect(getMemberSession(Date.parse(session.expiresAt))).toBeNull()
    expect(data.has(MEMBER_SESSION_KEY)).toBe(false)
  })

  it('treats malformed data as missing and drops it', () => {
    data.set(MEMBER_SESSION_KEY, '{not json')
    expect(getMemberSession(NOW)).toBeNull()
    expect(data.has(MEMBER_SESSION_KEY)).toBe(false)

    data.set(MEMBER_SESSION_KEY, JSON.stringify({ sessionToken: 'tok' }))
    expect(getMemberSession(NOW)).toBeNull()
  })

  it('clears the session', () => {
    setMemberSession(session)
    clearMemberSession()

    expect(getMemberSession(NOW)).toBeNull()
  })

  it('is a no-op without sessionStorage (SSR)', () => {
    vi.unstubAllGlobals()
    vi.stubGlobal('sessionStorage', undefined)

    expect(() => setMemberSession(session)).not.toThrow()
    expect(() => clearMemberSession()).not.toThrow()
    expect(getMemberSession(NOW)).toBeNull()
  })
})
