import { describe, expect, it, vi } from 'vitest'
import type { AuthClaims } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import type { RetreatOrgList } from '#/domain/retreatOrgList'
import { acceptRetreatOrgList } from './acceptRetreatOrgList'
import { finalizeRetreat } from './finalizeRetreat'
import { returnRetreatOrgList } from './returnRetreatOrgList'
import { sendRetreatOrgList } from './sendRetreatOrgList'
import { setRegistrationRoom } from './setRegistrationRoom'

const secretary: AuthClaims = { role: 'he_phai_secretary', orgUnitId: null }
const gdI: AuthClaims = { role: 'giao_doan_admin', orgUnitId: 'gd-i' }
const kiemSoat: AuthClaims = { role: 'kiem_soat', orgUnitId: null }
const list = { status: 'da_gui' } as RetreatOrgList

describe('sendRetreatOrgList', () => {
  it('sends the own org list of a giáo đoàn admin', async () => {
    const orgListStore = { send: vi.fn(async () => list) }
    const result = await sendRetreatOrgList(
      { claims: gdI, retreatId: 'r1', orgUnitId: 'gd-i' },
      { orgListStore },
    )
    expect(result).toBe(list)
    expect(orgListStore.send).toHaveBeenCalledWith({ retreatId: 'r1', orgUnitId: 'gd-i' })
  })

  it('lets hệ phái send on behalf of an org unit', async () => {
    const orgListStore = { send: vi.fn(async () => list) }
    await sendRetreatOrgList({ claims: secretary, retreatId: 'r1', orgUnitId: 'gd-ii' }, { orgListStore })
    expect(orgListStore.send).toHaveBeenCalled()
  })

  it('refuses another org unit and roles that cannot manage retreats', async () => {
    const orgListStore = { send: vi.fn() }
    await expect(
      sendRetreatOrgList({ claims: gdI, retreatId: 'r1', orgUnitId: 'gd-ii' }, { orgListStore }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      sendRetreatOrgList({ claims: kiemSoat, retreatId: 'r1', orgUnitId: 'gd-i' }, { orgListStore }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(orgListStore.send).not.toHaveBeenCalled()
  })
})

describe('acceptRetreatOrgList / returnRetreatOrgList', () => {
  it('accepts for hệ phái and refuses a giáo đoàn admin', async () => {
    const orgListStore = { accept: vi.fn(async () => list) }
    await acceptRetreatOrgList({ claims: secretary, retreatId: 'r1', orgUnitId: 'gd-i' }, { orgListStore })
    expect(orgListStore.accept).toHaveBeenCalledWith({ retreatId: 'r1', orgUnitId: 'gd-i' })
    await expect(
      acceptRetreatOrgList({ claims: gdI, retreatId: 'r1', orgUnitId: 'gd-i' }, { orgListStore }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('returns with the trimmed note', async () => {
    const orgListStore = { returnList: vi.fn(async () => list) }
    await returnRetreatOrgList(
      { claims: secretary, retreatId: 'r1', orgUnitId: 'gd-i', note: '  Thiếu 2 người  ' },
      { orgListStore },
    )
    expect(orgListStore.returnList).toHaveBeenCalledWith({
      retreatId: 'r1',
      orgUnitId: 'gd-i',
      note: 'Thiếu 2 người',
    })
  })

  it('requires a note and hệ phái scope', async () => {
    const orgListStore = { returnList: vi.fn() }
    await expect(
      returnRetreatOrgList(
        { claims: secretary, retreatId: 'r1', orgUnitId: 'gd-i', note: '   ' },
        { orgListStore },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' })
    await expect(
      returnRetreatOrgList(
        { claims: gdI, retreatId: 'r1', orgUnitId: 'gd-i', note: 'x' },
        { orgListStore },
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(orgListStore.returnList).not.toHaveBeenCalled()
  })
})

describe('finalizeRetreat', () => {
  const hePhaiRetreat: Pick<Retreat, 'id' | 'type' | 'orgUnitId'> = {
    id: 'r1',
    type: 'he_phai',
    orgUnitId: null,
  }
  const gdRetreat: Pick<Retreat, 'id' | 'type' | 'orgUnitId'> = {
    id: 'r2',
    type: 'giao_doan',
    orgUnitId: 'gd-i',
  }

  it('finalizes a hệ phái retreat for hệ phái only', async () => {
    const orgListStore = { finalize: vi.fn(async () => ({ officialCount: 3 }) as never) }
    await finalizeRetreat({ claims: secretary, retreat: hePhaiRetreat }, { orgListStore })
    expect(orgListStore.finalize).toHaveBeenCalledWith({ retreatId: 'r1' })
    await expect(
      finalizeRetreat({ claims: gdI, retreat: hePhaiRetreat }, { orgListStore }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('finalizes a giáo đoàn retreat for its organizer only', async () => {
    const orgListStore = { finalize: vi.fn(async () => ({ officialCount: 3 }) as never) }
    await finalizeRetreat({ claims: gdI, retreat: gdRetreat }, { orgListStore })
    expect(orgListStore.finalize).toHaveBeenCalledWith({ retreatId: 'r2' })
    await expect(
      finalizeRetreat(
        { claims: { role: 'giao_doan_admin', orgUnitId: 'gd-ii' }, retreat: gdRetreat },
        { orgListStore },
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})

describe('setRegistrationRoom', () => {
  it('trims the room and clears it when blank', async () => {
    const orgListStore = { setRoom: vi.fn(async () => ({}) as never) }
    await setRegistrationRoom({ claims: gdI, id: 'reg-1', room: ' A101 ' }, { orgListStore })
    expect(orgListStore.setRoom).toHaveBeenLastCalledWith({ id: 'reg-1', room: 'A101' })
    await setRegistrationRoom({ claims: gdI, id: 'reg-1', room: '  ' }, { orgListStore })
    expect(orgListStore.setRoom).toHaveBeenLastCalledWith({ id: 'reg-1', room: null })
  })

  it('refuses a role that cannot manage retreats', async () => {
    const orgListStore = { setRoom: vi.fn() }
    await expect(
      setRegistrationRoom({ claims: kiemSoat, id: 'reg-1', room: 'A1' }, { orgListStore }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(orgListStore.setRoom).not.toHaveBeenCalled()
  })
})
