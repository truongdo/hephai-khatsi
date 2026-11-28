import { describe, expect, it } from 'vitest'
import { canMemberAccessRegistration } from './memberSession'

describe('canMemberAccessRegistration (R52)', () => {
  it('allows the member’s own registration', () => {
    expect(canMemberAccessRegistration({ memberId: 'm1' }, { memberId: 'm1' })).toBe(true)
  })

  it('denies another member’s registration', () => {
    expect(canMemberAccessRegistration({ memberId: 'm1' }, { memberId: 'm2' })).toBe(false)
  })
})
