import { describe, expect, it, vi } from 'vitest'
import type { AuthClaims } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import { finishRetreat } from './finishRetreat'

const secretary: AuthClaims = { role: 'he_phai_secretary', orgUnitId: null }
const gdI: AuthClaims = { role: 'giao_doan_admin', orgUnitId: 'gd-i' }
const kiemSoat: AuthClaims = { role: 'kiem_soat', orgUnitId: null }
const finished = { id: 'r1', status: 'finished' } as Retreat

const gdRetreat = { id: 'r1', type: 'giao_doan', orgUnitId: 'gd-i', status: 'finalized' } as const
const hePhaiRetreat = { id: 'r2', type: 'he_phai', orgUnitId: null, status: 'finalized' } as const

describe('finishRetreat', () => {
  it('finishes a finalized retreat for its organizer', async () => {
    const finishStore = { finish: vi.fn(async () => ({ retreat: finished })) }
    await expect(finishRetreat({ claims: gdI, retreat: gdRetreat }, { finishStore })).resolves.toEqual({
      retreat: finished,
    })
    expect(finishStore.finish).toHaveBeenCalledWith({ retreatId: 'r1' })
    await finishRetreat({ claims: secretary, retreat: hePhaiRetreat }, { finishStore })
    expect(finishStore.finish).toHaveBeenCalledWith({ retreatId: 'r2' })
  })

  it('refuses other organizers, read-only roles and retreats that are not finalized', async () => {
    const finishStore = { finish: vi.fn() }
    await expect(
      finishRetreat({ claims: gdI, retreat: hePhaiRetreat }, { finishStore }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      finishRetreat({ claims: kiemSoat, retreat: gdRetreat }, { finishStore }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      finishRetreat({ claims: gdI, retreat: { ...gdRetreat, status: 'closed' } }, { finishStore }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(finishStore.finish).not.toHaveBeenCalled()
  })
})
