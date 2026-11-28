import { describe, expect, it } from 'vitest'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import { retreatRegistrationId } from '#/domain/retreatRegistration'
import type {
  ProxyRegistrationInput,
  RegistrationListItem,
  RegistrationMemberHit,
  RetreatRegistrationStore,
} from './retreatRegistrationRepo'

const NOW = '2026-07-19T10:00:00.000Z'

function sampleRegistration(
  overrides: Partial<RetreatRegistration> & Pick<RetreatRegistration, 'retreatId' | 'memberId'>,
): RetreatRegistration {
  const id = retreatRegistrationId(overrides.retreatId, overrides.memberId)
  const now = overrides.createdAt ?? NOW
  return {
    id,
    retreatId: overrides.retreatId,
    memberId: overrides.memberId,
    orgUnitId: overrides.orgUnitId ?? 'gd-i',
    registeredVia: overrides.registeredVia ?? 'proxy',
    registeredBy: overrides.registeredBy ?? 'admin-1',
    extraAnswers: overrides.extraAnswers ?? {},
    status: overrides.status ?? 'pending',
    rejectionReason: overrides.rejectionReason ?? null,
    approvedBy: overrides.approvedBy ?? null,
    approvedAt: overrides.approvedAt ?? null,
    participation: null,
    room: null,
    qrToken: null,
    withdrawReason: null,
    cancelledBy: null,
    cancelledAt: null,
    createdAt: now,
    updatedAt: overrides.updatedAt ?? now,
  }
}

function listItem(registration: RetreatRegistration): RegistrationListItem {
  return {
    registration,
    member: {
      id: registration.memberId,
      phapDanh: registration.memberId,
      theDanh: null,
      dienThoai: null,
      sanghaType: 'tang',
      giaoPhamHePhaiRank: null,
      thoGioiTyKheoYear: null,
      haLap: null,
    },
    orgUnit: { id: registration.orgUnitId, name: registration.orgUnitId, sortOrder: 1 },
    warnings: [],
  }
}

// In-memory stand-in with the Worker's list / review / cancel semantics, to
// pin down the contract callers rely on (cancelled rows are never listed, a
// review returns the updated rows in `ids` order).
function createMemoryRetreatRegistrationStore(): RetreatRegistrationStore & {
  registrations: Map<string, RetreatRegistration>
} {
  const registrations = new Map<string, RetreatRegistration>()

  const read = (id: string): RetreatRegistration => {
    const found = registrations.get(id)
    if (!found) throw new Error(`Missing registration ${id}`)
    return found
  }

  return {
    registrations,
    async create(input: ProxyRegistrationInput) {
      const registration = sampleRegistration({
        retreatId: input.retreatId,
        memberId: input.memberId,
        extraAnswers: input.extraAnswers,
      })
      registrations.set(registration.id, registration)
      return registration
    },
    async getById(id: string) {
      return registrations.get(id) ?? null
    },
    async list(input) {
      const listed = [...registrations.values()].filter(
        (reg) =>
          reg.retreatId === input.retreatId &&
          reg.status !== 'cancelled' &&
          (!input.status || reg.status === input.status),
      )
      const all = [...registrations.values()].filter(
        (reg) => reg.retreatId === input.retreatId && reg.status !== 'cancelled',
      )
      const count = (status: string) => all.filter((reg) => reg.status === status).length
      return {
        items: listed.map(listItem),
        nextCursor: null,
        stats: {
          total: all.length,
          pending: count('pending'),
          approved: count('approved'),
          rejected: count('rejected'),
        },
      }
    },
    async review(input) {
      return input.ids.map((id) => {
        const next: RetreatRegistration = {
          ...read(id),
          status: input.status,
          approvedBy: input.status === 'pending' ? null : 'admin-1',
          approvedAt: input.status === 'pending' ? null : NOW,
          rejectionReason: input.status === 'rejected' ? (input.rejectionReason ?? null) : null,
        }
        registrations.set(id, next)
        return next
      })
    },
    async cancel(id: string) {
      const next: RetreatRegistration = { ...read(id), status: 'cancelled', cancelledBy: 'admin-1', cancelledAt: NOW }
      registrations.set(id, next)
      return next
    },
    async searchMembers() {
      return { items: [] as RegistrationMemberHit[] }
    },
  }
}

describe('RetreatRegistrationStore memory contract', () => {
  it('create then getById round-trips the proxy registration', async () => {
    const store = createMemoryRetreatRegistrationStore()
    const reg = await store.create({
      retreatId: 'retreat-1',
      memberId: 'gd-i_tang_001',
      extraAnswers: { note: 'a' },
    })

    expect(reg).toMatchObject({ registeredVia: 'proxy', status: 'pending', extraAnswers: { note: 'a' } })
    expect(await store.getById(reg.id)).toEqual(reg)
  })

  it('list filters by retreat and status, omits cancelled, and counts stats', async () => {
    const store = createMemoryRetreatRegistrationStore()
    const a = await store.create({ retreatId: 'r1', memberId: 'm1', extraAnswers: {} })
    const b = await store.create({ retreatId: 'r1', memberId: 'm2', extraAnswers: {} })
    const c = await store.create({ retreatId: 'r1', memberId: 'm3', extraAnswers: {} })
    await store.create({ retreatId: 'r2', memberId: 'm4', extraAnswers: {} })
    await store.review({ ids: [b.id], status: 'approved' })
    await store.cancel(c.id)

    const all = await store.list({ retreatId: 'r1' })
    expect(all.items.map((item) => item.registration.id).sort()).toEqual([a.id, b.id].sort())
    expect(all.stats).toEqual({ total: 2, pending: 1, approved: 1, rejected: 0 })

    const approved = await store.list({ retreatId: 'r1', status: 'approved' })
    expect(approved.items.map((item) => item.registration.id)).toEqual([b.id])
    expect(approved.stats?.total).toBe(2)
  })

  it('review returns the updated registrations and can reset to pending', async () => {
    const store = createMemoryRetreatRegistrationStore()
    const a = await store.create({ retreatId: 'r1', memberId: 'm1', extraAnswers: {} })
    const b = await store.create({ retreatId: 'r1', memberId: 'm2', extraAnswers: {} })

    const rejected = await store.review({ ids: [b.id, a.id], status: 'rejected', rejectionReason: 'đủ chỉ tiêu' })
    expect(rejected.map((reg) => reg.id)).toEqual([b.id, a.id])
    expect(rejected[0]).toMatchObject({ status: 'rejected', approvedBy: 'admin-1', rejectionReason: 'đủ chỉ tiêu' })

    const [reset] = await store.review({ ids: [a.id], status: 'pending' })
    expect(reset).toMatchObject({ status: 'pending', approvedBy: null, rejectionReason: null })
  })

  it('cancel marks the registration cancelled', async () => {
    const store = createMemoryRetreatRegistrationStore()
    const reg = await store.create({ retreatId: 'r1', memberId: 'm1', extraAnswers: {} })

    expect(await store.cancel(reg.id)).toMatchObject({ status: 'cancelled', cancelledBy: 'admin-1' })
  })
})
