import { describe, expect, it } from 'vitest'
import { DomainError } from './errors'
import {
  DEFAULT_RETREAT_CERTIFICATE,
  DEFAULT_RETREAT_DOI_TUONG,
  type Retreat,
} from './retreat'
import { assertCanRegister, validateExtraAnswers } from './retreatRegistrationRules'

function retreat(overrides: Partial<Retreat> = {}): Retreat {
  return {
    id: 'r1',
    type: 'giao_doan',
    orgUnitId: 'gd-i',
    loai: 'khac',
    code: 'abc123',
    name: 'Khoa',
    diaDiem: 'TX',
    noiDung: 'n',
    doiTuong: { ...DEFAULT_RETREAT_DOI_TUONG },
    thoiGianBatDau: '2026-08-01T00:00:00.000Z',
    thoiGianKetThuc: '2026-08-07T00:00:00.000Z',
    dangKyMoTu: '2026-07-01T00:00:00.000Z',
    dangKyDongLuc: '2026-07-20T00:00:00.000Z',
    extraFields: [],
    quyenDangKy: 'both',
    participatingOrgUnitIds: 'all',
    certificate: { ...DEFAULT_RETREAT_CERTIFICATE },
    status: 'open',
    finalizedAt: null,
    finishedAt: null,
    createdBy: 'u1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

const now = '2026-07-10T00:00:00.000Z'
const member = { orgUnitId: 'gd-i' }

describe('assertCanRegister', () => {
  it('allows a first registration in the open window', () => {
    expect(() =>
      assertCanRegister({
        retreat: retreat(),
        member,
        orgListStatus: null,
        existing: null,
        via: 'self',
        nowIso: now,
      }),
    ).not.toThrow()
  })

  it('rejects duplicate non-cancelled registration (R8)', () => {
    expect(() =>
      assertCanRegister({
        retreat: retreat(),
        member,
        orgListStatus: null,
        existing: { status: 'pending' },
        via: 'self',
        nowIso: now,
      }),
    ).toThrow(DomainError)
  })

  it('allows re-register after cancelled', () => {
    expect(() =>
      assertCanRegister({
        retreat: retreat(),
        member,
        orgListStatus: 'chua_gui',
        existing: { status: 'cancelled' },
        via: 'self',
        nowIso: now,
      }),
    ).not.toThrow()
  })

  it('rejects wrong org for giao_doan (AC9)', () => {
    expect(() =>
      assertCanRegister({
        retreat: retreat(),
        member: { orgUnitId: 'gd-ii' },
        orgListStatus: null,
        existing: null,
        via: 'self',
        nowIso: now,
      }),
    ).toThrow(/outside this giao doan/)
  })

  it('rejects org not in he_phai participating list (AC9)', () => {
    expect(() =>
      assertCanRegister({
        retreat: retreat({
          type: 'he_phai',
          orgUnitId: null,
          participatingOrgUnitIds: ['gd-i'],
        }),
        member: { orgUnitId: 'gd-ii' },
        orgListStatus: null,
        existing: null,
        via: 'self',
        nowIso: now,
      }),
    ).toThrow(/not invited/)
  })

  it('rejects when org list already sent (R12 / AC14)', () => {
    expect(() =>
      assertCanRegister({
        retreat: retreat(),
        member,
        orgListStatus: 'da_gui',
        existing: null,
        via: 'proxy',
        nowIso: now,
      }),
    ).toThrow(/already sent/)
  })

  it('rejects outside window with a distinct message (AC10)', () => {
    expect(() =>
      assertCanRegister({
        retreat: retreat(),
        member,
        orgListStatus: null,
        existing: null,
        via: 'self',
        nowIso: '2026-08-01T00:00:00.000Z',
      }),
    ).toThrow(/outside the allowed window/)
  })
})

describe('validateExtraAnswers', () => {
  it('checks required typed answers (R13)', () => {
    const fields = [
      { key: 'n', label: 'N', kind: 'number' as const, required: true },
      { key: 'd', label: 'D', kind: 'date' as const, required: true },
      { key: 'c', label: 'C', kind: 'single_choice' as const, options: ['a', 'b'], required: true },
    ]
    expect(() => validateExtraAnswers(fields, { n: 1, d: '2026-01-02', c: 'a' })).not.toThrow()
    expect(() => validateExtraAnswers(fields, { n: 'x', d: '2026-01-02', c: 'a' })).toThrow(
      /must be a number/,
    )
    expect(() => validateExtraAnswers(fields, { n: 1, d: '01/02/2026', c: 'a' })).toThrow(/date/)
    expect(() => validateExtraAnswers(fields, { n: 1, d: '2026-01-02', c: 'z' })).toThrow(
      /not in options/,
    )
  })
})
