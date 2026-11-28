import { describe, expect, it, vi } from 'vitest'
import type { AuthClaims } from '#/domain/authClaims'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type { RetreatRegistrationStore } from '#/repositories/retreatRegistrationRepo'
import { reviewRetreatRegistrations } from './reviewRetreatRegistrations'

const gdAdminClaims: AuthClaims = { role: 'giao_doan_admin', orgUnitId: 'gd-i' }

const updated = [{ id: 'reg-1', status: 'approved' }] as RetreatRegistration[]

function memoryStore() {
  const review = vi.fn<RetreatRegistrationStore['review']>(async () => updated)
  return { review }
}

describe('reviewRetreatRegistrations', () => {
  it('approves in one request, clears the reason and returns the updated records', async () => {
    const registrationStore = memoryStore()

    const result = await reviewRetreatRegistrations(
      { claims: gdAdminClaims, ids: ['reg-1', 'reg-2'], status: 'approved', rejectionReason: 'ignored' },
      { registrationStore },
    )

    expect(result).toBe(updated)
    expect(registrationStore.review).toHaveBeenCalledTimes(1)
    expect(registrationStore.review).toHaveBeenCalledWith({
      ids: ['reg-1', 'reg-2'],
      status: 'approved',
      rejectionReason: null,
    })
  })

  it('rejects with a trimmed reason, or null when blank', async () => {
    const registrationStore = memoryStore()

    await reviewRetreatRegistrations(
      { claims: gdAdminClaims, ids: ['reg-1'], status: 'rejected', rejectionReason: '  lý do  ' },
      { registrationStore },
    )
    await reviewRetreatRegistrations(
      { claims: gdAdminClaims, ids: ['reg-1'], status: 'rejected', rejectionReason: '   ' },
      { registrationStore },
    )

    expect(registrationStore.review).toHaveBeenNthCalledWith(1, {
      ids: ['reg-1'],
      status: 'rejected',
      rejectionReason: 'lý do',
    })
    expect(registrationStore.review).toHaveBeenNthCalledWith(2, {
      ids: ['reg-1'],
      status: 'rejected',
      rejectionReason: null,
    })
  })

  it('resets a decision back to pending (R15)', async () => {
    const registrationStore = memoryStore()

    await reviewRetreatRegistrations(
      { claims: gdAdminClaims, ids: ['reg-1'], status: 'pending', rejectionReason: 'old' },
      { registrationStore },
    )

    expect(registrationStore.review).toHaveBeenCalledWith({
      ids: ['reg-1'],
      status: 'pending',
      rejectionReason: null,
    })
  })

  it('fails when ids is empty', async () => {
    const registrationStore = memoryStore()

    await expect(
      reviewRetreatRegistrations(
        { claims: gdAdminClaims, ids: [], status: 'approved' },
        { registrationStore },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' })
    expect(registrationStore.review).not.toHaveBeenCalled()
  })

  it('fails for a role that cannot manage retreats', async () => {
    const registrationStore = memoryStore()

    await expect(
      reviewRetreatRegistrations(
        { claims: { role: 'kiem_soat', orgUnitId: null }, ids: ['reg-1'], status: 'approved' },
        { registrationStore },
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(registrationStore.review).not.toHaveBeenCalled()
  })

  it('passes the Worker error through when the org list is already sent', async () => {
    const registrationStore = {
      review: vi.fn(async () => {
        throw Object.assign(new Error('Org list already sent'), { code: 'INVALID_STATUS' })
      }),
    }

    await expect(
      reviewRetreatRegistrations(
        { claims: gdAdminClaims, ids: ['reg-1'], status: 'approved' },
        { registrationStore },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_STATUS' })
  })
})
