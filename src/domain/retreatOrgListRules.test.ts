import { describe, expect, it } from 'vitest'
import { DomainError } from './errors'
import {
  assertCanAcceptOrgList,
  assertCanFinalizeGiaoDoan,
  assertCanFinalizeHePhai,
  assertCanReturnOrgList,
  assertCanSendOrgList,
  assertCanSetRoom,
} from './retreatOrgListRules'

function expectCode(fn: () => void, code: string) {
  try {
    fn()
    expect.fail('expected DomainError')
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError)
    expect((error as DomainError).code).toBe(code)
  }
}

describe('assertCanSendOrgList (R18, AC19)', () => {
  const base = {
    retreat: { type: 'he_phai' as const, status: 'closed' as const },
    orgListStatus: null as null,
    hasRegistrations: true,
    hasPending: false,
  }

  it('allows send when closed, has registrations, no pending, and not yet sent', () => {
    expect(() => assertCanSendOrgList(base)).not.toThrow()
    expect(() => assertCanSendOrgList({ ...base, orgListStatus: 'da_tra_lai' })).not.toThrow()
  })

  it('refuses a giao doan retreat, open retreat, already sent, empty or pending part', () => {
    expectCode(() => assertCanSendOrgList({ ...base, retreat: { type: 'giao_doan', status: 'closed' } }), 'INVALID_STATUS')
    expectCode(() => assertCanSendOrgList({ ...base, retreat: { type: 'he_phai', status: 'open' } }), 'INVALID_STATUS')
    expectCode(() => assertCanSendOrgList({ ...base, orgListStatus: 'da_gui' }), 'INVALID_STATUS')
    expectCode(() => assertCanSendOrgList({ ...base, orgListStatus: 'da_nhan' }), 'INVALID_STATUS')
    expectCode(() => assertCanSendOrgList({ ...base, hasRegistrations: false }), 'INVALID_STATUS')
    expectCode(() => assertCanSendOrgList({ ...base, hasPending: true }), 'INVALID_STATUS')
  })
})

describe('assertCanAcceptOrgList / assertCanReturnOrgList (R19, AC20)', () => {
  const retreat = { type: 'he_phai' as const, status: 'closed' as const }

  it('accepts only a sent list', () => {
    expect(() => assertCanAcceptOrgList({ retreat, orgListStatus: 'da_gui' })).not.toThrow()
    expectCode(() => assertCanAcceptOrgList({ retreat, orgListStatus: 'chua_gui' }), 'INVALID_STATUS')
    expectCode(() => assertCanAcceptOrgList({ retreat, orgListStatus: 'da_nhan' }), 'INVALID_STATUS')
  })

  it('returns a sent or accepted list with a required note', () => {
    expect(() =>
      assertCanReturnOrgList({ retreat, orgListStatus: 'da_gui', note: 'Bổ sung CCCD' }),
    ).not.toThrow()
    expect(() =>
      assertCanReturnOrgList({ retreat, orgListStatus: 'da_nhan', note: '  ok  ' }),
    ).not.toThrow()
    expectCode(
      () => assertCanReturnOrgList({ retreat, orgListStatus: 'da_gui', note: '   ' }),
      'INVALID_INPUT',
    )
    expectCode(
      () => assertCanReturnOrgList({ retreat, orgListStatus: 'chua_gui', note: 'x' }),
      'INVALID_STATUS',
    )
  })

  it('refuses accept/return after finalize', () => {
    const finalized = { type: 'he_phai' as const, status: 'finalized' as const }
    expectCode(() => assertCanAcceptOrgList({ retreat: finalized, orgListStatus: 'da_gui' }), 'INVALID_STATUS')
    expectCode(
      () => assertCanReturnOrgList({ retreat: finalized, orgListStatus: 'da_gui', note: 'x' }),
      'INVALID_STATUS',
    )
  })
})

describe('assertCanFinalizeHePhai / GiaoDoan (R20, R21, AC21, AC22)', () => {
  it('requires a closed he phai retreat with at least one accepted list', () => {
    expect(() =>
      assertCanFinalizeHePhai({ retreat: { type: 'he_phai', status: 'closed' }, acceptedListCount: 1 }),
    ).not.toThrow()
    expectCode(
      () => assertCanFinalizeHePhai({ retreat: { type: 'he_phai', status: 'closed' }, acceptedListCount: 0 }),
      'INVALID_STATUS',
    )
    expectCode(
      () => assertCanFinalizeHePhai({ retreat: { type: 'he_phai', status: 'open' }, acceptedListCount: 1 }),
      'INVALID_STATUS',
    )
    expectCode(
      () => assertCanFinalizeHePhai({ retreat: { type: 'giao_doan', status: 'closed' }, acceptedListCount: 1 }),
      'INVALID_STATUS',
    )
  })

  it('lets a giao doan retreat finalize when closed with no pending', () => {
    expect(() =>
      assertCanFinalizeGiaoDoan({ retreat: { type: 'giao_doan', status: 'closed' }, hasPending: false }),
    ).not.toThrow()
    expectCode(
      () => assertCanFinalizeGiaoDoan({ retreat: { type: 'giao_doan', status: 'closed' }, hasPending: true }),
      'INVALID_STATUS',
    )
    expectCode(
      () => assertCanFinalizeGiaoDoan({ retreat: { type: 'he_phai', status: 'closed' }, hasPending: false }),
      'INVALID_STATUS',
    )
  })
})

describe('assertCanSetRoom (R31)', () => {
  it('allows approved or official until finished', () => {
    expect(() =>
      assertCanSetRoom({ retreat: { status: 'closed' }, registrationStatus: 'approved', participation: null }),
    ).not.toThrow()
    expect(() =>
      assertCanSetRoom({
        retreat: { status: 'finalized' },
        registrationStatus: 'approved',
        participation: 'official',
      }),
    ).not.toThrow()
  })

  it('refuses finished, cancelled, withdrawn, or not approved', () => {
    expectCode(
      () =>
        assertCanSetRoom({
          retreat: { status: 'finished' },
          registrationStatus: 'approved',
          participation: 'official',
        }),
      'INVALID_STATUS',
    )
    expectCode(
      () =>
        assertCanSetRoom({
          retreat: { status: 'closed' },
          registrationStatus: 'pending',
          participation: null,
        }),
      'INVALID_STATUS',
    )
    expectCode(
      () =>
        assertCanSetRoom({
          retreat: { status: 'closed' },
          registrationStatus: 'cancelled',
          participation: null,
        }),
      'INVALID_STATUS',
    )
  })
})
