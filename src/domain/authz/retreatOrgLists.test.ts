import { describe, expect, it } from 'vitest'
import { canDecideOrgList } from './retreatOrgLists'
import {
  anon,
  gdAdmin,
  hePhaiAdmin,
  hePhaiRetreatDraft,
  kiemSoat,
  legacyAdmin,
  retreatDraft,
  secretary,
} from './testFixtures'

describe('canDecideOrgList', () => {
  const hp = hePhaiRetreatDraft()

  it('is for the hệ phái scope on a hệ phái retreat', () => {
    expect(canDecideOrgList(hePhaiAdmin, hp)).toBe(true)
    expect(canDecideOrgList(legacyAdmin, hp)).toBe(true)
    expect(canDecideOrgList(secretary, hp)).toBe(true)
  })

  it('is denied to giáo đoàn admins, kiem_soat and anonymous', () => {
    expect(canDecideOrgList(gdAdmin, hp)).toBe(false)
    expect(canDecideOrgList(kiemSoat, hp)).toBe(false)
    expect(canDecideOrgList(anon, hp)).toBe(false)
  })

  it('does not apply to a giáo đoàn retreat', () => {
    expect(canDecideOrgList(hePhaiAdmin, retreatDraft())).toBe(false)
  })
})
