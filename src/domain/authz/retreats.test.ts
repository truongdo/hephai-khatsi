import { describe, expect, it } from 'vitest'
import { canListDirectory } from './caller'
import {
  canCreateRetreat,
  canDeleteRetreat,
  canListRetreats,
  canManageRetreat,
  canUpdateRetreat,
  canViewRetreat,
} from './retreats'
import {
  anon,
  gdAdmin,
  hePhaiAdmin,
  hePhaiRetreatDraft,
  kiemSoat,
  legacyAdmin,
  patch,
  retreatDraft,
  secretary,
  signedIn,
} from './testFixtures'

// Ported from firestoreRules.integration.test.ts (`retreats + role claims`).
// Get by id is public, so the get cases have no counterpart.

const rGdI = retreatDraft({ id: 'r-gd-i', createdBy: 'admin-uid' })
const rGdII = retreatDraft({ id: 'r-gd-ii', orgUnitId: 'gd-ii', name: 'Other org', createdBy: 'admin-uid' })
const rOpen = retreatDraft({
  id: 'r-open',
  status: 'open',
  createdBy: 'admin-uid',
  updatedAt: '2026-01-02T00:00:00.000Z',
})

describe('retreats + role claims', () => {
  it('giao_doan_admin can create/get in own org; get by id is public, write to other org denied', () => {
    expect(canCreateRetreat(gdAdmin, retreatDraft({ createdBy: 'gd-admin' }))).toBe(true)
    expect(canCreateRetreat(gdAdmin, retreatDraft({ id: 'r2', orgUnitId: 'gd-ii', createdBy: 'gd-admin' }))).toBe(false)
    expect(canUpdateRetreat(gdAdmin, rGdII, patch(rGdII, { name: 'x' }))).toBe(false)
    expect(canDeleteRetreat(gdAdmin, rGdII)).toBe(false)
    expect(canDeleteRetreat(gdAdmin, rGdI)).toBe(true)
  })

  it('giao_doan_admin list requires orgUnitId filter matching claim', () => {
    expect(canListDirectory(gdAdmin, { orgUnitId: null })).toBe(false)
    expect(canListDirectory(gdAdmin, { orgUnitId: 'gd-i' })).toBe(true)
  })

  it('kiem_soat can get retreat by id but cannot list or write retreats or orgUnits', () => {
    expect(canListDirectory(kiemSoat, { orgUnitId: null })).toBe(false)
    expect(canListDirectory(kiemSoat, { orgUnitId: 'gd-i' })).toBe(false)
    expect(canCreateRetreat(kiemSoat, retreatDraft({ createdBy: 'ks' }))).toBe(false)
    expect(canUpdateRetreat(kiemSoat, rGdI, patch(rGdI, { name: 'x' }))).toBe(false)
    expect(canDeleteRetreat(kiemSoat, rGdI)).toBe(false)
  })

  it('rejects invalid retreat status transitions at the rules layer', () => {
    expect(
      canUpdateRetreat(legacyAdmin, rOpen, patch(rOpen, { status: 'draft', updatedAt: '2026-01-03T00:00:00.000Z' })),
    ).toBe(false)
    const closed = patch(rOpen, { status: 'closed', updatedAt: '2026-01-03T00:00:00.000Z' })
    expect(canUpdateRetreat(legacyAdmin, rOpen, closed)).toBe(true)
    expect(
      canUpdateRetreat(legacyAdmin, closed, patch(closed, { name: 'Updated name', updatedAt: '2026-01-04T00:00:00.000Z' })),
    ).toBe(true)
    expect(canUpdateRetreat(legacyAdmin, closed, patch(closed, { status: 'open' }))).toBe(true)
    expect(canUpdateRetreat(legacyAdmin, rGdI, patch(rGdI, { status: 'open' }))).toBe(true)
    expect(canUpdateRetreat(legacyAdmin, rGdI, patch(rGdI, { status: 'closed' }))).toBe(false)
    expect(canUpdateRetreat(legacyAdmin, closed, patch(closed, { status: 'draft' }))).toBe(false)
  })

  it('denies a status change bundled with other edits', () => {
    expect(canUpdateRetreat(legacyAdmin, rOpen, patch(rOpen, { status: 'closed', name: 'x' }))).toBe(false)
  })

  it('denies changing type, org unit, creator or creation time', () => {
    for (const changes of [
      { type: 'he_phai' },
      { orgUnitId: 'gd-ii' },
      { createdBy: 'someone' },
      { createdAt: '2026-02-01T00:00:00.000Z' },
    ]) {
      expect(canUpdateRetreat(legacyAdmin, rGdI, patch(rGdI, changes))).toBe(false)
    }
  })

  it('only creates giáo đoàn drafts stamped with the caller uid', () => {
    expect(canCreateRetreat(gdAdmin, retreatDraft({ createdBy: 'someone-else' }))).toBe(false)
    expect(canCreateRetreat(legacyAdmin, retreatDraft({ createdBy: 'admin-uid', type: 'he_phai' }))).toBe(false)
    expect(canCreateRetreat(legacyAdmin, retreatDraft({ createdBy: 'admin-uid', status: 'open' }))).toBe(false)
    expect(canCreateRetreat(secretary, retreatDraft({ createdBy: 'hp-sec', orgUnitId: 'gd-ii' }))).toBe(true)
  })

  it('deletes drafts only', () => {
    expect(canDeleteRetreat(legacyAdmin, rOpen)).toBe(false)
    expect(canDeleteRetreat(legacyAdmin, rGdI)).toBe(true)
  })

  it('legacy admin:true can still write orgUnits and retreats', () => {
    expect(canCreateRetreat(legacyAdmin, retreatDraft({ id: 'r3', createdBy: 'admin-uid' }))).toBe(true)
  })
})

const hp = hePhaiRetreatDraft()
const gdAdminNoOrg = signedIn('gd-no-org', { role: 'giao_doan_admin' })

describe('hệ phái retreats', () => {
  it('only the hệ phái scope creates a hệ phái draft, with no org unit (AC1)', () => {
    expect(canCreateRetreat(hePhaiAdmin, hePhaiRetreatDraft())).toBe(true)
    expect(canCreateRetreat(secretary, hePhaiRetreatDraft({ createdBy: 'hp-sec' }))).toBe(true)
    expect(canCreateRetreat(gdAdmin, hePhaiRetreatDraft({ createdBy: 'gd-admin' }))).toBe(false)
    expect(canCreateRetreat(kiemSoat, hePhaiRetreatDraft({ createdBy: 'ks' }))).toBe(false)
    expect(canCreateRetreat(anon, hePhaiRetreatDraft())).toBe(false)
    expect(canCreateRetreat(hePhaiAdmin, hePhaiRetreatDraft({ orgUnitId: 'gd-i' }))).toBe(false)
    expect(canCreateRetreat(hePhaiAdmin, hePhaiRetreatDraft({ createdBy: 'other' }))).toBe(false)
    expect(canCreateRetreat(hePhaiAdmin, hePhaiRetreatDraft({ status: 'open' }))).toBe(false)
  })

  it('a giáo đoàn retreat needs an org unit', () => {
    expect(canCreateRetreat(hePhaiAdmin, retreatDraft({ orgUnitId: null, createdBy: 'hp-admin' }))).toBe(false)
  })

  it('views: giáo đoàn admin sees own and hệ phái retreats, not other giáo đoàn ones', () => {
    expect(canViewRetreat(hePhaiAdmin, rGdII)).toBe(true)
    expect(canViewRetreat(gdAdmin, hp)).toBe(true)
    expect(canViewRetreat(gdAdmin, rGdI)).toBe(true)
    expect(canViewRetreat(gdAdmin, rGdII)).toBe(false)
    expect(canViewRetreat(gdAdminNoOrg, rGdI)).toBe(false)
    expect(canViewRetreat(kiemSoat, hp)).toBe(false)
    expect(canViewRetreat(anon, hp)).toBe(false)
  })

  it('manages: a giáo đoàn admin organizes only their own giáo đoàn retreats', () => {
    expect(canManageRetreat(hePhaiAdmin, hp)).toBe(true)
    expect(canManageRetreat(hePhaiAdmin, rGdII)).toBe(true)
    expect(canManageRetreat(gdAdmin, rGdI)).toBe(true)
    expect(canManageRetreat(gdAdmin, rGdII)).toBe(false)
    expect(canManageRetreat(gdAdmin, hp)).toBe(false)
    expect(canManageRetreat(gdAdminNoOrg, rGdI)).toBe(false)
    expect(canManageRetreat(kiemSoat, rGdI)).toBe(false)
    expect(canManageRetreat(anon, rGdI)).toBe(false)
  })

  it('a giáo đoàn admin cannot edit, open or delete a hệ phái retreat', () => {
    expect(canUpdateRetreat(gdAdmin, hp, patch(hp, { name: 'x' }))).toBe(false)
    expect(canUpdateRetreat(gdAdmin, hp, patch(hp, { status: 'open' }))).toBe(false)
    expect(canDeleteRetreat(gdAdmin, hp)).toBe(false)
    expect(canUpdateRetreat(hePhaiAdmin, hp, patch(hp, { status: 'open' }))).toBe(true)
    expect(canDeleteRetreat(hePhaiAdmin, hp)).toBe(true)
  })

  it('denies changing the code', () => {
    expect(canUpdateRetreat(hePhaiAdmin, hp, patch(hp, { code: 'zzz' }))).toBe(false)
  })
})

describe('retreat list scope', () => {
  it('hệ phái scope lists any filter', () => {
    expect(canListRetreats(hePhaiAdmin, { orgUnitId: null })).toBe(true)
    expect(canListRetreats(secretary, { orgUnitId: 'gd-ii', type: 'giao_doan' })).toBe(true)
  })

  it('giáo đoàn admin lists own org (with hệ phái retreats) or the hệ phái retreats', () => {
    expect(canListRetreats(gdAdmin, { orgUnitId: 'gd-i' })).toBe(true)
    expect(canListRetreats(gdAdmin, { orgUnitId: null, type: 'he_phai' })).toBe(true)
    expect(canListRetreats(gdAdmin, { orgUnitId: null })).toBe(false)
    expect(canListRetreats(gdAdmin, { orgUnitId: 'gd-ii' })).toBe(false)
    expect(canListRetreats(gdAdmin, { orgUnitId: 'gd-ii', type: 'he_phai' })).toBe(false)
    expect(canListRetreats(gdAdminNoOrg, { orgUnitId: 'gd-i' })).toBe(false)
  })

  it('kiem_soat and anonymous cannot list', () => {
    expect(canListRetreats(kiemSoat, { orgUnitId: null, type: 'he_phai' })).toBe(false)
    expect(canListRetreats(anon, { orgUnitId: null })).toBe(false)
  })
})

describe('retreat lifecycle updates', () => {
  const NOW = '2026-02-01T00:00:00.000Z'
  const closed = patch(rGdI, { status: 'closed' })
  const finalized = patch(rGdI, { status: 'finalized', finalizedAt: NOW })
  const finished = patch(finalized, { status: 'finished', finishedAt: NOW })

  it('finalizes a closed retreat, stamping finalizedAt', () => {
    expect(canUpdateRetreat(gdAdmin, closed, patch(closed, { status: 'finalized', finalizedAt: NOW, updatedAt: NOW }))).toBe(true)
    expect(canUpdateRetreat(gdAdmin, closed, patch(closed, { status: 'finalized', updatedAt: NOW }))).toBe(false)
    expect(canUpdateRetreat(gdAdmin, rOpen, patch(rOpen, { status: 'finalized', finalizedAt: NOW }))).toBe(false)
  })

  it('finishes a finalized retreat, stamping finishedAt', () => {
    expect(canUpdateRetreat(gdAdmin, finalized, patch(finalized, { status: 'finished', finishedAt: NOW }))).toBe(true)
    expect(canUpdateRetreat(gdAdmin, finalized, patch(finalized, { status: 'finished' }))).toBe(false)
    expect(canUpdateRetreat(gdAdmin, closed, patch(closed, { status: 'finished', finishedAt: NOW }))).toBe(false)
  })

  it('does not step back after finalize', () => {
    for (const status of ['draft', 'open', 'closed'] as const) {
      expect(canUpdateRetreat(gdAdmin, finalized, patch(finalized, { status }))).toBe(false)
    }
    expect(canUpdateRetreat(gdAdmin, finished, patch(finished, { status: 'finalized' }))).toBe(false)
  })

  it('does not stamp finalizedAt / finishedAt without a status change', () => {
    expect(canUpdateRetreat(gdAdmin, closed, patch(closed, { finalizedAt: NOW }))).toBe(false)
    expect(canUpdateRetreat(gdAdmin, finalized, patch(finalized, { finishedAt: NOW }))).toBe(false)
  })

  it('a finalized retreat only takes the R5 subset', () => {
    expect(canUpdateRetreat(gdAdmin, finalized, patch(finalized, { diaDiem: 'new', noiDung: 'x' }))).toBe(true)
    expect(
      canUpdateRetreat(gdAdmin, finalized, patch(finalized, { certificate: { ...finalized.certificate, enabled: true } })),
    ).toBe(true)
    expect(canUpdateRetreat(gdAdmin, finalized, patch(finalized, { name: 'x' }))).toBe(false)
    expect(canUpdateRetreat(gdAdmin, finalized, patch(finalized, { thoiGianBatDau: '2026-09-01T00:00:00.000Z' }))).toBe(false)
  })

  it('a finished retreat is view only', () => {
    expect(canUpdateRetreat(gdAdmin, finished, patch(finished, { diaDiem: 'new' }))).toBe(false)
    expect(canDeleteRetreat(gdAdmin, finished)).toBe(false)
  })
})
