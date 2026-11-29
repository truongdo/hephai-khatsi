import { describe, expect, it } from 'vitest'
import { memberRegistrationDisplayStatus } from './memberRegistrationDisplay'
import { registrationDraft } from './authz/testFixtures'

describe('memberRegistrationDisplayStatus', () => {
  it('uses registration status before participation is set', () => {
    expect(memberRegistrationDisplayStatus(registrationDraft({ status: 'pending' }))).toBe(
      'pending',
    )
    expect(memberRegistrationDisplayStatus(registrationDraft({ status: 'approved' }))).toBe(
      'approved',
    )
    expect(memberRegistrationDisplayStatus(registrationDraft({ status: 'rejected' }))).toBe(
      'rejected',
    )
  })

  it('prefers participation after finalize / finish (6.3)', () => {
    expect(
      memberRegistrationDisplayStatus(
        registrationDraft({ status: 'approved', participation: 'official' }),
      ),
    ).toBe('official')
    expect(
      memberRegistrationDisplayStatus(
        registrationDraft({ status: 'approved', participation: 'completed' }),
      ),
    ).toBe('completed')
  })
})
