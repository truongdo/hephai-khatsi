import { describe, expect, it, vi } from 'vitest'
import type { AuthClaims } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type { RetreatRegistrationStore } from '#/repositories/retreatRegistrationRepo'
import { createRetreatRegistration } from './createRetreatRegistration'

const claims: AuthClaims = { role: 'giao_doan_admin', orgUnitId: 'gd-i' }

const retreat: Pick<Retreat, 'id' | 'extraFields'> = {
  id: 'retreat-1',
  extraFields: [{ key: 'note', label: 'Ghi chú', kind: 'short_text', required: true }],
}

const created = { id: 'retreat-1_m1', status: 'pending', registeredVia: 'proxy' } as RetreatRegistration

function memoryStore() {
  const create = vi.fn<RetreatRegistrationStore['create']>(async () => created)
  return { create }
}

describe('createRetreatRegistration', () => {
  it('sends the proxy registration and returns the record the Worker made', async () => {
    const registrationStore = memoryStore()

    const result = await createRetreatRegistration(
      { claims, retreat, memberId: 'm1', extraAnswers: { note: 'Xe khách' } },
      { registrationStore },
    )

    expect(result).toBe(created)
    expect(registrationStore.create).toHaveBeenCalledWith({
      retreatId: 'retreat-1',
      memberId: 'm1',
      extraAnswers: { note: 'Xe khách' },
    })
  })

  it('rejects without claims', async () => {
    const registrationStore = memoryStore()

    await expect(
      createRetreatRegistration(
        { claims: null, retreat, memberId: 'm1', extraAnswers: { note: 'a' } },
        { registrationStore },
      ),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
    expect(registrationStore.create).not.toHaveBeenCalled()
  })

  it('rejects a role that cannot manage retreats', async () => {
    const registrationStore = memoryStore()

    await expect(
      createRetreatRegistration(
        { claims: { role: 'kiem_soat', orgUnitId: null }, retreat, memberId: 'm1', extraAnswers: { note: 'a' } },
        { registrationStore },
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(registrationStore.create).not.toHaveBeenCalled()
  })

  it('rejects a missing required answer before calling the Worker', async () => {
    const registrationStore = memoryStore()

    await expect(
      createRetreatRegistration(
        { claims, retreat, memberId: 'm1', extraAnswers: {} },
        { registrationStore },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' })
    expect(registrationStore.create).not.toHaveBeenCalled()
  })

  it('passes the Worker error through (e.g. duplicate or list already sent)', async () => {
    const registrationStore = {
      create: vi.fn(async () => {
        throw Object.assign(new Error('Member is already registered'), { code: 'ALREADY_EXISTS' })
      }),
    }

    await expect(
      createRetreatRegistration(
        { claims, retreat, memberId: 'm1', extraAnswers: { note: 'a' } },
        { registrationStore },
      ),
    ).rejects.toMatchObject({ code: 'ALREADY_EXISTS' })
  })
})
