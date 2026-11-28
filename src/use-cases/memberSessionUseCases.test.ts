import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { endMemberSession } from './endMemberSession'
import { getMemberSession } from './memberSessionStorage'
import { verifyMemberSession } from './verifyMemberSession'

const farFuture = '2999-01-01T00:00:00.000Z'

describe('member session use-cases', () => {
  beforeEach(() => {
    const data = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('verify keeps the granted session, end revokes and forgets it', async () => {
    const grant = { sessionToken: 'tok', expiresAt: farFuture, memberId: 'm1' }
    const endSession = vi.fn().mockResolvedValue(undefined)

    const result = await verifyMemberSession(
      { phone: '0901234567', cccd: '001099012345', ngaySinh: '1990-01-01' },
      { verifySession: async () => grant },
    )
    expect(result).toEqual(grant)
    expect(getMemberSession()).toEqual(grant)

    await endMemberSession({ endSession })
    expect(endSession).toHaveBeenCalledWith('tok')
    expect(getMemberSession()).toBeNull()
  })

  it('end forgets the session even when the Worker call fails', async () => {
    await verifyMemberSession(
      { phone: '0901234567', cccd: '001099012345', ngaySinh: '1990-01-01' },
      { verifySession: async () => ({ sessionToken: 'tok', expiresAt: farFuture, memberId: 'm1' }) },
    )

    await expect(
      endMemberSession({ endSession: async () => Promise.reject(new Error('offline')) }),
    ).rejects.toThrow('offline')
    expect(getMemberSession()).toBeNull()
  })

  it('end without a session does not call the Worker', async () => {
    const endSession = vi.fn()

    await endMemberSession({ endSession })

    expect(endSession).not.toHaveBeenCalled()
  })
})
