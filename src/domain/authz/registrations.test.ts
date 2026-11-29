import { describe, expect, it } from 'vitest'
import { canListDirectory } from './caller'
import {
  canActOnOrgPart,
  canCreateRegistration,
  canProxyRegister,
  canReviewRegistration,
} from './registrations'
import {
  anon,
  gdAdmin,
  hePhaiAdmin,
  hePhaiRetreatDraft,
  kiemSoat,
  legacyAdmin,
  MEMBER_ID,
  patch,
  RETREAT_ID,
  registrationDraft,
  retreatDraft,
  secretary,
} from './testFixtures'

// Ported from firestoreRules.integration.test.ts (`retreatRegistrations`).
// Get by id is public, so the get cases have no counterpart.

const APPROVE = {
  status: 'approved',
  approvedAt: '2026-01-02T00:00:00.000Z',
  rejectionReason: null,
  updatedAt: '2026-01-02T00:00:00.000Z',
}

const ownRetreat = retreatDraft({ id: RETREAT_ID })
const ownOrg = registrationDraft()
const otherOrg = registrationDraft({ retreatId: 'r-gd-ii', orgUnitId: 'gd-ii' })

describe('retreatRegistrations', () => {
  it('allows anonymous self registration with pending shape', () => {
    expect(canCreateRegistration(anon, registrationDraft())).toBe(true)
  })

  it('allows signed-in staff to create self registration (public /r while logged in)', () => {
    expect(canCreateRegistration(legacyAdmin, registrationDraft({ memberId: 'gd-i_tang_self_staff' }))).toBe(true)
  })

  it('rejects create shapes other than a fresh pending registration', () => {
    expect(canCreateRegistration(anon, registrationDraft({ id: 'wrong-id' }))).toBe(false)
    expect(canCreateRegistration(anon, registrationDraft({ status: 'approved' }))).toBe(false)
    expect(canCreateRegistration(anon, registrationDraft({ approvedBy: 'x' }))).toBe(false)
    expect(canCreateRegistration(anon, registrationDraft({ approvedAt: '2026-01-02T00:00:00.000Z' }))).toBe(false)
    expect(canCreateRegistration(anon, registrationDraft({ rejectionReason: 'x' }))).toBe(false)
    expect(canCreateRegistration(anon, registrationDraft({ registeredBy: 'anon' }))).toBe(false)
  })

  it('denies anonymous list', () => {
    expect(canListDirectory(anon, { orgUnitId: null })).toBe(false)
  })

  it('giao_doan_admin list own org succeeds; public get allows cross-org doc by id', () => {
    expect(canListDirectory(gdAdmin, { orgUnitId: 'gd-i' })).toBe(true)
    expect(canListDirectory(gdAdmin, { orgUnitId: 'gd-ii' })).toBe(false)
  })

  it('allows he_phai_admin to approve own-org registration', () => {
    expect(canReviewRegistration(hePhaiAdmin, ownRetreat, ownOrg, patch(ownOrg, { ...APPROVE, approvedBy: 'hp-admin' }))).toBe(true)
  })

  it('allows giao_doan_admin to approve and reject own-org registration', () => {
    const approve = registrationDraft({ memberId: 'gd-i_tang_approve' })
    expect(canReviewRegistration(gdAdmin, ownRetreat, approve, patch(approve, { ...APPROVE, approvedBy: 'gd-admin' }))).toBe(true)

    const rejectNoReason = registrationDraft({ memberId: 'gd-i_tang_reject_no_reason' })
    expect(
      canReviewRegistration(
        gdAdmin,
        ownRetreat,
        rejectNoReason,
        patch(rejectNoReason, { ...APPROVE, status: 'rejected', approvedBy: 'gd-admin' }),
      ),
    ).toBe(true)

    const rejectWithReason = registrationDraft({ memberId: 'gd-i_tang_reject_with_reason' })
    expect(
      canReviewRegistration(
        gdAdmin,
        ownRetreat,
        rejectWithReason,
        patch(rejectWithReason, {
          ...APPROVE,
          status: 'rejected',
          approvedBy: 'gd-admin',
          rejectionReason: 'Không đủ điều kiện',
        }),
      ),
    ).toBe(true)
  })

  it('denies an approval with a rejection reason or an empty rejection reason', () => {
    expect(
      canReviewRegistration(gdAdmin, ownRetreat, ownOrg, patch(ownOrg, { ...APPROVE, approvedBy: 'gd-admin', rejectionReason: 'x' })),
    ).toBe(false)
    expect(
      canReviewRegistration(
        gdAdmin,
        ownRetreat,
        ownOrg,
        patch(ownOrg, { ...APPROVE, status: 'rejected', approvedBy: 'gd-admin', rejectionReason: '' }),
      ),
    ).toBe(false)
  })

  it('denies a review stamped with another uid', () => {
    expect(canReviewRegistration(gdAdmin, ownRetreat, ownOrg, patch(ownOrg, { ...APPROVE, approvedBy: 'someone-else' }))).toBe(false)
  })

  it('denies anonymous update of registration status', () => {
    expect(canReviewRegistration(anon, ownRetreat, ownOrg, patch(ownOrg, { ...APPROVE, approvedBy: 'anon' }))).toBe(false)
  })

  it('denies giao_doan_admin cross-org registration update', () => {
    expect(canReviewRegistration(gdAdmin, ownRetreat, otherOrg, patch(otherOrg, { ...APPROVE, approvedBy: 'gd-admin' }))).toBe(false)
  })

  describe('review transitions (R15)', () => {
    const approved = registrationDraft({
      status: 'approved',
      approvedBy: 'admin-uid',
      approvedAt: '2026-01-02T00:00:00.000Z',
    })
    const reject = { status: 'rejected', approvedBy: 'hp-admin', approvedAt: '2026-01-03T00:00:00.000Z', rejectionReason: 'Too late', updatedAt: '2026-01-03T00:00:00.000Z' }
    const RESET = { status: 'pending', approvedBy: null, approvedAt: null, rejectionReason: null, updatedAt: '2026-01-03T00:00:00.000Z' }

    it('allows switching between approved and rejected', () => {
      expect(canReviewRegistration(hePhaiAdmin, ownRetreat, approved, patch(approved, reject))).toBe(true)
      const rejected = patch(approved, reject)
      expect(
        canReviewRegistration(hePhaiAdmin, ownRetreat, rejected, patch(rejected, { ...APPROVE, approvedBy: 'hp-admin', approvedAt: '2026-01-04T00:00:00.000Z' })),
      ).toBe(true)
    })

    it('allows resetting an approved or rejected registration to pending, with no reviewer or reason', () => {
      expect(canReviewRegistration(gdAdmin, ownRetreat, approved, patch(approved, RESET))).toBe(true)
      expect(canReviewRegistration(gdAdmin, ownRetreat, patch(approved, reject), patch(approved, RESET))).toBe(true)
      expect(canReviewRegistration(gdAdmin, ownRetreat, approved, patch(approved, { ...RESET, approvedBy: 'gd-admin' }))).toBe(false)
      expect(canReviewRegistration(gdAdmin, ownRetreat, approved, patch(approved, { ...RESET, rejectionReason: 'x' }))).toBe(false)
    })

    it('denies reviewing a cancelled registration', () => {
      const cancelled = registrationDraft({ status: 'cancelled', cancelledBy: 'x', cancelledAt: '2026-01-02T00:00:00.000Z' })
      expect(canReviewRegistration(legacyAdmin, ownRetreat, cancelled, patch(cancelled, { ...APPROVE, approvedBy: 'admin-uid' }))).toBe(false)
      expect(canReviewRegistration(legacyAdmin, ownRetreat, cancelled, patch(cancelled, RESET))).toBe(false)
    })

    it('denies a giáo đoàn admin on another giáo đoàn retreat', () => {
      expect(canReviewRegistration(gdAdmin, retreatDraft({ orgUnitId: 'gd-ii' }), ownOrg, patch(ownOrg, { ...APPROVE, approvedBy: 'gd-admin' }))).toBe(false)
    })
  })

  it('denies changing memberId alongside status review', () => {
    const after = patch(ownOrg, { ...APPROVE, approvedBy: 'admin-uid', memberId: 'gd-i_tang_different' })
    expect(canReviewRegistration(legacyAdmin, ownRetreat, ownOrg, after)).toBe(false)
  })

  it('denies changing extra answers alongside status review', () => {
    const after = patch(ownOrg, { ...APPROVE, approvedBy: 'admin-uid', extraAnswers: { a: 'b' } })
    expect(canReviewRegistration(legacyAdmin, ownRetreat, ownOrg, after)).toBe(false)
  })

  it('allows giao_doan_admin proxy create in own org', () => {
    const proxy = registrationDraft({
      memberId: 'gd-i_tang_099999999999',
      registeredVia: 'proxy',
      registeredBy: 'gd-admin',
    })
    expect(proxy.id).toBe(`${RETREAT_ID}_gd-i_tang_099999999999`)
    expect(canCreateRegistration(gdAdmin, proxy)).toBe(true)
  })

  it('denies proxy create in another org, by anonymous, or stamped with another uid', () => {
    const proxy = { registeredVia: 'proxy' as const, registeredBy: 'gd-admin' }
    expect(canCreateRegistration(gdAdmin, registrationDraft({ ...proxy, retreatId: 'r-gd-ii', orgUnitId: 'gd-ii' }))).toBe(false)
    expect(canCreateRegistration(anon, registrationDraft(proxy))).toBe(false)
    expect(canCreateRegistration(gdAdmin, registrationDraft({ ...proxy, registeredBy: 'someone-else' }))).toBe(false)
  })
})

it('denies a create that already carries a participation, room, withdrawal or cancellation', () => {
  for (const changes of [
    { participation: 'official' as const },
    { room: 'A1' },
    { withdrawReason: 'x' },
    { cancelledBy: 'someone' },
    { cancelledAt: '2026-01-02T00:00:00.000Z' },
  ]) {
    expect(canCreateRegistration(anon, registrationDraft(changes))).toBe(false)
  }
})

it('denies a review that also sets participation, room or cancellation', () => {
  for (const changes of [
    { participation: 'official' },
    { room: 'A1' },
    { qrToken: 'tok' },
    { withdrawReason: 'x' },
    { cancelledBy: 'admin-uid' },
    { cancelledAt: '2026-01-02T00:00:00.000Z' },
  ]) {
    expect(canReviewRegistration(legacyAdmin, ownRetreat, ownOrg, patch(ownOrg, { ...APPROVE, approvedBy: 'admin-uid', ...changes }))).toBe(false)
  }
})

describe('canActOnOrgPart (6.11)', () => {
  const hp = hePhaiRetreatDraft()
  const gdI = retreatDraft()
  const gdII = retreatDraft({ orgUnitId: 'gd-ii' })

  it('hệ phái scope acts on any part of any retreat', () => {
    for (const caller of [hePhaiAdmin, legacyAdmin, secretary]) {
      expect(canActOnOrgPart(caller, hp, 'gd-ii')).toBe(true)
      expect(canActOnOrgPart(caller, gdI, 'gd-i')).toBe(true)
    }
  })

  it('giáo đoàn admin acts on their own part of a hệ phái retreat and of their own giáo đoàn retreat', () => {
    expect(canActOnOrgPart(gdAdmin, hp, 'gd-i')).toBe(true)
    expect(canActOnOrgPart(gdAdmin, gdI, 'gd-i')).toBe(true)
  })

  it('giáo đoàn admin cannot act on another org part or another giáo đoàn retreat', () => {
    expect(canActOnOrgPart(gdAdmin, hp, 'gd-ii')).toBe(false)
    expect(canActOnOrgPart(gdAdmin, gdI, 'gd-ii')).toBe(false)
    expect(canActOnOrgPart(gdAdmin, gdII, 'gd-i')).toBe(false)
  })

  it('kiem_soat and anonymous cannot act', () => {
    expect(canActOnOrgPart(kiemSoat, hp, 'gd-i')).toBe(false)
    expect(canActOnOrgPart(anon, hp, 'gd-i')).toBe(false)
  })
})

describe('canProxyRegister', () => {
  const hp = hePhaiRetreatDraft()
  const gdI = retreatDraft()
  const member = { orgUnitId: 'gd-i' }

  it('registers a member of the caller org part', () => {
    expect(canProxyRegister(gdAdmin, hp, member)).toBe(true)
    expect(canProxyRegister(gdAdmin, gdI, member)).toBe(true)
    expect(canProxyRegister(hePhaiAdmin, hp, { orgUnitId: 'gd-ii' })).toBe(true)
  })

  it('denies another org unit’s member, kiem_soat and anonymous', () => {
    expect(canProxyRegister(gdAdmin, hp, { orgUnitId: 'gd-ii' })).toBe(false)
    expect(canProxyRegister(kiemSoat, hp, member)).toBe(false)
    expect(canProxyRegister(anon, hp, member)).toBe(false)
  })

  it('denies when the retreat only allows self registration', () => {
    expect(canProxyRegister(hePhaiAdmin, retreatDraft({ quyenDangKy: 'tu_dang_ky' }), member)).toBe(false)
    expect(canProxyRegister(hePhaiAdmin, retreatDraft({ quyenDangKy: 'proxy_only' }), member)).toBe(true)
  })

  it('denies a member outside the retreat scope', () => {
    expect(canProxyRegister(hePhaiAdmin, retreatDraft({ orgUnitId: 'gd-ii' }), member)).toBe(false)
    expect(canProxyRegister(hePhaiAdmin, hePhaiRetreatDraft({ participatingOrgUnitIds: ['gd-ii'] }), member)).toBe(false)
    expect(canProxyRegister(gdAdmin, hePhaiRetreatDraft({ participatingOrgUnitIds: ['gd-i'] }), member)).toBe(true)
  })
})

it('uses the registration id the rules tests use', () => {
  expect(ownOrg.id).toBe(`${RETREAT_ID}_${MEMBER_ID}`)
})
