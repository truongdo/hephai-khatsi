import { describe, expect, it } from 'vitest'
import { canEditAttendance, canRecordAttendance } from './retreatAttendance'
import {
  anon,
  gdAdmin,
  hePhaiAdmin,
  hePhaiRetreatDraft,
  kiemSoat,
  retreatDraft,
  signedIn,
} from './testFixtures'

const retreat = retreatDraft()
const staff = ['staff@example.vn', 'Other@Example.vn']

describe('canRecordAttendance', () => {
  it('allows a signed-in user whose email is on the staff list, ignoring case', () => {
    expect(canRecordAttendance(signedIn('u1', {}, 'staff@example.vn'), retreat, staff)).toBe(true)
    expect(canRecordAttendance(signedIn('u2', {}, 'STAFF@example.vn'), retreat, staff)).toBe(true)
    expect(canRecordAttendance(signedIn('u3', {}, 'other@example.vn'), retreat, staff)).toBe(true)
  })

  it('needs no staff role', () => {
    expect(canRecordAttendance(signedIn('u1', {}, 'staff@example.vn'), retreat, staff)).toBe(true)
    expect(canRecordAttendance(signedIn('ks', { role: 'kiem_soat' }, 'staff@example.vn'), retreat, staff)).toBe(true)
  })

  it('denies a role holder who is not on the list (AC30)', () => {
    expect(canRecordAttendance(hePhaiAdmin, retreat, staff)).toBe(false)
    expect(canRecordAttendance(gdAdmin, retreat, staff)).toBe(false)
    expect(canRecordAttendance(kiemSoat, retreat, staff)).toBe(false)
  })

  it('denies anonymous, a user without an email, and an empty list', () => {
    expect(canRecordAttendance(anon, retreat, staff)).toBe(false)
    expect(canRecordAttendance(signedIn('u1', {}, null), retreat, staff)).toBe(false)
    expect(canRecordAttendance(signedIn('u1', {}, null), retreat, [''])).toBe(false)
    expect(canRecordAttendance(signedIn('u1', {}, 'staff@example.vn'), retreat, [])).toBe(false)
  })
})

describe('canEditAttendance', () => {
  it('is an organizer operation', () => {
    expect(canEditAttendance(gdAdmin, retreat)).toBe(true)
    expect(canEditAttendance(hePhaiAdmin, retreat)).toBe(true)
    expect(canEditAttendance(hePhaiAdmin, hePhaiRetreatDraft())).toBe(true)
  })

  it('is denied to non-organizers, staff and kiem_soat', () => {
    expect(canEditAttendance(gdAdmin, hePhaiRetreatDraft())).toBe(false)
    expect(canEditAttendance(gdAdmin, retreatDraft({ orgUnitId: 'gd-ii' }))).toBe(false)
    expect(canEditAttendance(kiemSoat, retreat)).toBe(false)
    expect(canEditAttendance(signedIn('u1', {}, 'staff@example.vn'), retreat)).toBe(false)
    expect(canEditAttendance(anon, retreat)).toBe(false)
  })
})
