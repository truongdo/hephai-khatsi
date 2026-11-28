import { describe, expect, it, vi } from 'vitest'
import type { AuthClaims } from '#/domain/authClaims'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type { RetreatRegistrationStore } from '#/repositories/retreatRegistrationRepo'
import { cancelRetreatRegistration } from './cancelRetreatRegistration'

const gdAdminClaims: AuthClaims = { role: 'giao_doan_admin', orgUnitId: 'gd-i' }

describe('cancelRetreatRegistration', () => {
  it('cancels through the store and returns the cancelled record', async () => {
    const cancelled = { id: 'reg-1', status: 'cancelled' } as RetreatRegistration
    const registrationStore = { cancel: vi.fn<RetreatRegistrationStore['cancel']>(async () => cancelled) }

    const result = await cancelRetreatRegistration(
      { claims: gdAdminClaims, id: 'reg-1' },
      { registrationStore },
    )

    expect(result).toBe(cancelled)
    expect(registrationStore.cancel).toHaveBeenCalledWith('reg-1')
  })

  it('fails for a role that cannot manage retreats', async () => {
    const registrationStore = { cancel: vi.fn() }

    await expect(
      cancelRetreatRegistration(
        { claims: { role: 'kiem_soat', orgUnitId: null }, id: 'reg-1' },
        { registrationStore },
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(registrationStore.cancel).not.toHaveBeenCalled()
  })

  it('passes the Worker error through when the org list is already sent', async () => {
    const registrationStore = {
      cancel: vi.fn(async () => {
        throw Object.assign(new Error('Org list already sent'), { code: 'INVALID_STATUS' })
      }),
    }

    await expect(
      cancelRetreatRegistration({ claims: gdAdminClaims, id: 'reg-1' }, { registrationStore }),
    ).rejects.toMatchObject({ code: 'INVALID_STATUS' })
  })
})
