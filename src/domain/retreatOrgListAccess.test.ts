import { describe, expect, it } from 'vitest'
import type { AuthClaims } from './authClaims'
import { RETREAT_STATUSES, type Retreat } from './retreat'
import {
  canAcceptOrgList,
  canActOnOrgList,
  canDecideOrgLists,
  canFinalizeGiaoDoan,
  canFinalizeHePhai,
  canFinalizeRetreat,
  canReturnOrgList,
  canSetRoom,
  orgListSendBlock,
} from './retreatOrgListAccess'
import { assertCanSendOrgList } from './retreatOrgListRules'

const secretary: AuthClaims = { role: 'he_phai_secretary', orgUnitId: null }
const gdI: AuthClaims = { role: 'giao_doan_admin', orgUnitId: 'gd-i' }
const kiemSoat: AuthClaims = { role: 'kiem_soat', orgUnitId: null }

const hePhai = { type: 'he_phai', orgUnitId: null } as const
const gdRetreat = { type: 'giao_doan', orgUnitId: 'gd-i' } as const

describe('org list access', () => {
  it('lets hệ phái act on any org list and a giáo đoàn admin only on their own', () => {
    expect(canActOnOrgList(secretary, 'gd-ii')).toBe(true)
    expect(canActOnOrgList(gdI, 'gd-i')).toBe(true)
    expect(canActOnOrgList(gdI, 'gd-ii')).toBe(false)
    expect(canActOnOrgList(kiemSoat, 'gd-i')).toBe(false)
  })

  it('lets only the hệ phái scope decide lists', () => {
    expect(canDecideOrgLists(secretary)).toBe(true)
    expect(canDecideOrgLists(gdI)).toBe(false)
    expect(canDecideOrgLists(kiemSoat)).toBe(false)
  })

  it('finalizes a hệ phái retreat by hệ phái and a giáo đoàn retreat by its organizer', () => {
    expect(canFinalizeRetreat(secretary, hePhai)).toBe(true)
    expect(canFinalizeRetreat(gdI, hePhai)).toBe(false)
    expect(canFinalizeRetreat(gdI, gdRetreat)).toBe(true)
    expect(canFinalizeRetreat({ role: 'giao_doan_admin', orgUnitId: 'gd-ii' }, gdRetreat)).toBe(false)
    expect(canFinalizeRetreat(secretary, gdRetreat)).toBe(true)
  })

  it('agrees with assertCanSendOrgList on when a list can be sent', () => {
    for (const status of RETREAT_STATUSES) {
      for (const registrationCount of [0, 2]) {
        for (const pendingCount of [0, 1]) {
          const block = orgListSendBlock({ retreat: { status }, registrationCount, pendingCount })
          let sendable = true
          try {
            assertCanSendOrgList({
              retreat: { type: 'he_phai', status },
              orgListStatus: null,
              hasRegistrations: registrationCount > 0,
              hasPending: pendingCount > 0,
            })
          } catch {
            sendable = false
          }
          expect(block === null).toBe(sendable)
        }
      }
    }
  })

  it('names the first reason that blocks sending', () => {
    expect(orgListSendBlock({ retreat: { status: 'open' }, registrationCount: 0, pendingCount: 0 })).toBe(
      'not_closed',
    )
    expect(orgListSendBlock({ retreat: { status: 'closed' }, registrationCount: 0, pendingCount: 0 })).toBe(
      'no_registrations',
    )
    expect(orgListSendBlock({ retreat: { status: 'closed' }, registrationCount: 3, pendingCount: 1 })).toBe(
      'pending',
    )
  })

  it('mirrors the accept, return and finalize rules', () => {
    const closed: Pick<Retreat, 'type' | 'status'> = { type: 'he_phai', status: 'closed' }
    expect(canAcceptOrgList(closed, 'da_gui')).toBe(true)
    expect(canAcceptOrgList(closed, 'da_nhan')).toBe(false)
    expect(canReturnOrgList(closed, 'da_nhan')).toBe(true)
    expect(canReturnOrgList(closed, 'chua_gui')).toBe(false)
    expect(canReturnOrgList({ type: 'he_phai', status: 'finalized' }, 'da_nhan')).toBe(false)
    expect(canSetRoom('closed', { status: 'approved', participation: null })).toBe(true)
    expect(canSetRoom('finalized', { status: 'approved', participation: 'official' })).toBe(true)
    expect(canSetRoom('finalized', { status: 'approved', participation: 'withdrawn' })).toBe(false)
    expect(canSetRoom('closed', { status: 'pending', participation: null })).toBe(false)
    expect(canSetRoom('finished', { status: 'approved', participation: 'completed' })).toBe(false)
    expect(canFinalizeHePhai(closed, 0)).toBe(false)
    expect(canFinalizeHePhai(closed, 1)).toBe(true)
    expect(canFinalizeGiaoDoan({ type: 'giao_doan', status: 'closed' }, 1)).toBe(false)
    expect(canFinalizeGiaoDoan({ type: 'giao_doan', status: 'closed' }, 0)).toBe(true)
    expect(canFinalizeGiaoDoan({ type: 'giao_doan', status: 'open' }, 0)).toBe(false)
  })
})
