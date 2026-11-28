import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  anon,
  gdAdmin,
  hePhaiAdmin,
  hePhaiRetreatDraft,
  kiemSoat,
  memberDraft,
  registrationDraft,
  retreatDraft,
  secretary,
  signedIn,
} from '#/domain/authz/testFixtures'
import type { Member } from '#/domain/types'
import type { Retreat } from '#/domain/retreat'
import type { RetreatOrgList } from '#/domain/retreatOrgList'
import type { RetreatRegistration, RegistrationStatus } from '#/domain/retreatRegistration'
import type {
  FinalizeResult,
  ListOrgListsResult,
  ListRetreatActionsResult,
} from '#/repositories/retreatOrgListRepo'
import { memberToRow } from '../rows/member'
import { registrationToRow } from '../rows/registration'
import { retreatToRow } from '../rows/retreat'
import { clearData, insertStatement } from '../test/db'
import { NOW, callData, expectDomainError, fullTableScans, queryPlansOf } from '../test/callData'

const HP = 'r-hp-closed'
const GD = 'r-gd-closed'
const gdIiAdmin = signedIn('gd-ii-admin', { role: 'giao_doan_admin', orgUnitId: 'gd-ii' })
const LATER = '2026-07-25T04:00:00.000Z'

const closedHePhai = (overrides: Partial<Retreat> = {}) =>
  hePhaiRetreatDraft({ id: HP, code: 'hp-code', status: 'closed', ...overrides })
const closedGiaoDoan = (overrides: Partial<Retreat> = {}) =>
  retreatDraft({ id: GD, code: 'gd-code', status: 'closed', ...overrides })

async function seed(table: string, rows: Record<string, never>[]): Promise<void> {
  await env.DB.batch(rows.map((row) => insertStatement(table, row)))
}
const seedRetreats = (...retreats: Retreat[]) => seed('retreats', retreats.map(retreatToRow) as never)

let seq = 0

/** Seeds a member of `orgUnitId` and their registration with `status`. */
async function registered(
  retreatId: string,
  orgUnitId: string,
  status: RegistrationStatus,
  member: Partial<Member> = {},
): Promise<RetreatRegistration> {
  seq += 1
  const person = memberDraft({ orgUnitId, cccd: String(200000000000 + seq), ...member })
  const registration = registrationDraft({
    retreatId,
    memberId: person.id,
    orgUnitId,
    status,
    ...(status === 'approved' ? { approvedBy: 'hp-admin', approvedAt: '2026-07-21T00:00:00.000Z' } : {}),
  })
  await seed('members', [memberToRow(person)] as never)
  await seed('retreat_registrations', [registrationToRow(registration)] as never)
  return registration
}

async function registrationRow(id: string) {
  return env.DB.prepare('SELECT participation, qr_token, room, version FROM retreat_registrations WHERE id = ?')
    .bind(id)
    .first<{ participation: string | null; qr_token: string | null; room: string | null; version: number }>()
}

async function retreatStatus(id: string): Promise<string | null> {
  return env.DB.prepare('SELECT status FROM retreats WHERE id = ?').bind(id).first<string>('status')
}

const send = (orgUnitId: string, caller = gdAdmin, now = NOW) =>
  callData<RetreatOrgList>('retreat-org-lists/send', { retreatId: HP, orgUnitId }, caller, now)
const accept = (orgUnitId: string, caller = secretary, now = NOW) =>
  callData<RetreatOrgList>('retreat-org-lists/accept', { retreatId: HP, orgUnitId }, caller, now)
const returnList = (orgUnitId: string, note: unknown, caller = secretary) =>
  callData<RetreatOrgList>('retreat-org-lists/return', { retreatId: HP, orgUnitId, note }, caller)
const listOrgLists = (body: Record<string, unknown>, caller = hePhaiAdmin) =>
  callData<ListOrgListsResult>('retreat-org-lists/list', { retreatId: HP, ...body }, caller)
const finalize = (retreatId: string, caller = hePhaiAdmin, now = LATER) =>
  callData<FinalizeResult>('retreats/finalize', { retreatId }, caller, now)

beforeEach(async () => {
  await clearData()
})

describe('retreat-org-lists/send (R18, AC19)', () => {
  beforeEach(async () => {
    await seedRetreats(closedHePhai())
  })

  it('sends a closed part with no pending: da_gui with sender, time and live approved count', async () => {
    await registered(HP, 'gd-i', 'approved')
    await registered(HP, 'gd-i', 'approved')
    await registered(HP, 'gd-i', 'rejected')
    const list = await send('gd-i')
    expect(list).toEqual({
      retreatId: HP,
      orgUnitId: 'gd-i',
      status: 'da_gui',
      sentBy: 'gd-admin',
      sentAt: NOW,
      approvedCount: 2,
      returnNote: null,
      decidedBy: null,
      decidedAt: null,
      version: 1,
    })
    // Both sides read the same status.
    for (const caller of [gdAdmin, secretary]) {
      const result = await listOrgLists({}, caller)
      expect(result.items.find((item) => item.orgUnit.id === 'gd-i')?.list).toEqual(list)
    }
  })

  it('lets the hệ phái scope send on behalf of a giáo đoàn', async () => {
    await registered(HP, 'gd-ii', 'approved')
    expect((await send('gd-ii', hePhaiAdmin)).sentBy).toBe('hp-admin')
  })

  it('refuses while the retreat is open, with pending, without registrations, or twice', async () => {
    await clearData()
    await seedRetreats(closedHePhai({ status: 'open' }))
    await registered(HP, 'gd-i', 'approved')
    await expectDomainError(send('gd-i'), 'INVALID_STATUS')

    await clearData()
    await seedRetreats(closedHePhai())
    await registered(HP, 'gd-i', 'approved')
    await registered(HP, 'gd-i', 'pending')
    await expectDomainError(send('gd-i'), 'INVALID_STATUS')
    await expectDomainError(send('gd-ii', hePhaiAdmin), 'INVALID_STATUS')

    await clearData()
    await seedRetreats(closedHePhai())
    await registered(HP, 'gd-i', 'approved')
    await send('gd-i')
    await expectDomainError(send('gd-i'), 'INVALID_STATUS')
  })

  it('does not count cancelled registrations as registrations', async () => {
    await registered(HP, 'gd-i', 'cancelled')
    await expectDomainError(send('gd-i'), 'INVALID_STATUS')
  })

  it('refuses a giáo đoàn admin of another org unit, kiểm soát and anon', async () => {
    await registered(HP, 'gd-i', 'approved')
    await expectDomainError(send('gd-i', gdIiAdmin), 'FORBIDDEN')
    await expectDomainError(send('gd-i', kiemSoat), 'FORBIDDEN')
    await expectDomainError(send('gd-i', anon), 'FORBIDDEN')
  })

  it('refuses a giáo đoàn retreat (no send step, R21)', async () => {
    await seedRetreats(closedGiaoDoan())
    await registered(GD, 'gd-i', 'approved')
    await expectDomainError(
      callData('retreat-org-lists/send', { retreatId: GD, orgUnitId: 'gd-i' }, gdAdmin),
      'INVALID_STATUS',
    )
  })

  it('freezes the part afterwards: review and cancel are refused (R14, R15)', async () => {
    const approved = await registered(HP, 'gd-i', 'approved')
    await send('gd-i')
    await expectDomainError(
      callData('registrations/review', { ids: [approved.id], status: 'rejected' }, gdAdmin),
      'INVALID_STATUS',
    )
    await expectDomainError(callData('registrations/cancel', { id: approved.id }, gdAdmin), 'INVALID_STATUS')
  })
})

describe('retreat-org-lists/accept and return (R19, AC20)', () => {
  beforeEach(async () => {
    await seedRetreats(closedHePhai())
    await registered(HP, 'gd-i', 'approved')
    await send('gd-i')
  })

  it('accepts a sent list, keeping the sent count', async () => {
    expect(await accept('gd-i', secretary, LATER)).toMatchObject({
      status: 'da_nhan',
      approvedCount: 1,
      sentBy: 'gd-admin',
      decidedBy: 'hp-sec',
      decidedAt: LATER,
      version: 2,
    })
  })

  it('returns with a required note the giáo đoàn sees, then the giáo đoàn edits and sends again', async () => {
    await expectDomainError(returnList('gd-i', '   '), 'INVALID_INPUT')
    await expectDomainError(returnList('gd-i', undefined), 'INVALID_INPUT')
    const returned = await returnList('gd-i', '  Thiếu 1 vị  ')
    expect(returned).toMatchObject({ status: 'da_tra_lai', returnNote: 'Thiếu 1 vị', decidedBy: 'hp-sec' })

    const seen = await listOrgLists({}, gdAdmin)
    expect(seen.items.map((item) => item.list?.returnNote)).toEqual(['Thiếu 1 vị'])

    // Unfrozen: the giáo đoàn can review again, then send.
    const extra = await registered(HP, 'gd-i', 'pending')
    await callData('registrations/review', { ids: [extra.id], status: 'approved' }, gdAdmin)
    const resent = await send('gd-i', gdAdmin, LATER)
    expect(resent).toMatchObject({
      status: 'da_gui',
      approvedCount: 2,
      sentAt: LATER,
      returnNote: null,
      decidedBy: null,
      decidedAt: null,
      version: 3,
    })
  })

  it('can still return an accepted list until finalize', async () => {
    await accept('gd-i')
    expect((await returnList('gd-i', 'Sai phòng')).status).toBe('da_tra_lai')
  })

  it('refuses accepting a list that is not sent, or accepted already', async () => {
    await accept('gd-i')
    await expectDomainError(accept('gd-i'), 'INVALID_STATUS')
    await expectDomainError(accept('gd-ii'), 'INVALID_STATUS')
    await expectDomainError(returnList('gd-ii', 'x'), 'INVALID_STATUS')
  })

  it('lets only the hệ phái scope decide', async () => {
    await expectDomainError(accept('gd-i', gdAdmin), 'FORBIDDEN')
    await expectDomainError(returnList('gd-i', 'x', gdAdmin), 'FORBIDDEN')
    await expectDomainError(accept('gd-i', kiemSoat), 'FORBIDDEN')
    expect((await accept('gd-i', hePhaiAdmin)).decidedBy).toBe('hp-admin')
  })
})

describe('retreats/finalize (R20–R22, AC21–AC23)', () => {
  it('lists not-accepted org units, then makes only accepted approved official with a QR token', async () => {
    await seedRetreats(closedHePhai())
    const gdIApproved = await registered(HP, 'gd-i', 'approved')
    const gdIRejected = await registered(HP, 'gd-i', 'rejected')
    const gdIiApproved = await registered(HP, 'gd-ii', 'approved')
    const gdIiiPending = await registered(HP, 'gd-iii', 'pending')
    await send('gd-i')
    await accept('gd-i')
    await send('gd-ii', hePhaiAdmin)

    const before = await listOrgLists({})
    expect(before.acceptedListCount).toBe(1)
    expect(before.notAcceptedOrgUnits).toEqual([
      { id: 'gd-ii', name: 'Giáo đoàn II', status: 'da_gui' },
      { id: 'gd-iii', name: 'Giáo đoàn III', status: 'chua_gui' },
    ])
    expect(before.items.map((item) => [item.orgUnit.id, item.registrationCount, item.approvedCount, item.pendingCount]))
      .toEqual([
        ['gd-i', 2, 1, 0],
        ['gd-ii', 1, 1, 0],
        ['gd-iii', 1, 0, 1],
      ])

    const result = await finalize(HP)
    expect(result).toMatchObject({ officialCount: 1, notOfficialCount: 1 })
    expect(result.retreat).toMatchObject({ status: 'finalized', finalizedAt: LATER, updatedAt: LATER })
    expect(await retreatStatus(HP)).toBe('finalized')

    const official = await registrationRow(gdIApproved.id)
    expect(official?.participation).toBe('official')
    expect(official?.qr_token).toMatch(/^[0-9a-f]{64}$/)
    expect(await registrationRow(gdIiApproved.id)).toMatchObject({ participation: 'not_official', qr_token: null })
    expect(await registrationRow(gdIRejected.id)).toMatchObject({ participation: null, qr_token: null })
    expect(await registrationRow(gdIiiPending.id)).toMatchObject({ participation: null, qr_token: null })
  })

  it('refuses a hệ phái finalize without an accepted list, or by a giáo đoàn admin', async () => {
    await seedRetreats(closedHePhai())
    await registered(HP, 'gd-i', 'approved')
    await send('gd-i')
    await expectDomainError(finalize(HP), 'INVALID_STATUS')
    await accept('gd-i')
    await expectDomainError(finalize(HP, gdAdmin), 'FORBIDDEN')
    expect(await retreatStatus(HP)).toBe('closed')
  })

  it('finalizes a giáo đoàn retreat directly: every approved registration is official (AC22)', async () => {
    await seedRetreats(closedGiaoDoan())
    const a = await registered(GD, 'gd-i', 'approved')
    const b = await registered(GD, 'gd-i', 'approved')
    await registered(GD, 'gd-i', 'rejected')
    const result = await finalize(GD, gdAdmin)
    expect(result).toMatchObject({ officialCount: 2, notOfficialCount: 0, retreat: { status: 'finalized' } })
    const tokens = [(await registrationRow(a.id))?.qr_token, (await registrationRow(b.id))?.qr_token]
    expect(tokens.every((token) => /^[0-9a-f]{64}$/.test(token ?? ''))).toBe(true)
    expect(new Set(tokens).size).toBe(2)
  })

  it('refuses a giáo đoàn finalize with pending, while open, or by another org unit', async () => {
    await seedRetreats(closedGiaoDoan(), closedGiaoDoan({ id: 'r-gd-open', code: 'gd-open', status: 'open' }))
    await registered(GD, 'gd-i', 'pending')
    await expectDomainError(finalize(GD, gdAdmin), 'INVALID_STATUS')
    await expectDomainError(finalize('r-gd-open', gdAdmin), 'INVALID_STATUS')
    await expectDomainError(finalize(GD, gdIiAdmin), 'FORBIDDEN')
  })

  it('refuses a second finalize and keeps the QR tokens (AC23)', async () => {
    await seedRetreats(closedGiaoDoan())
    const people = await Promise.all(
      Array.from({ length: 40 }, (_, i) => registered(GD, 'gd-i', i % 4 === 0 ? 'rejected' : 'approved')),
    )
    const result = await finalize(GD, gdAdmin)
    expect(result.officialCount).toBe(30)
    const rows = await Promise.all(people.map((person) => registrationRow(person.id)))
    const tokens = rows.map((row) => row?.qr_token).filter((token): token is string => token != null)
    expect(tokens).toHaveLength(30)
    expect(new Set(tokens).size).toBe(30)
    for (const person of people) {
      expect(tokens.some((token) => token.includes(person.memberId) || token.includes(person.id))).toBe(false)
    }

    await expectDomainError(finalize(GD, gdAdmin), 'INVALID_STATUS')
    const after = await Promise.all(people.map((person) => registrationRow(person.id)))
    expect(after.map((row) => row?.qr_token)).toEqual(rows.map((row) => row?.qr_token))
  })

  it('freezes everything after finalize: send, accept, return, review and cancel are refused', async () => {
    await seedRetreats(closedHePhai())
    const official = await registered(HP, 'gd-i', 'approved')
    const gdIi = await registered(HP, 'gd-ii', 'approved')
    await send('gd-i')
    await accept('gd-i')
    await send('gd-ii', hePhaiAdmin)
    await finalize(HP)

    await expectDomainError(accept('gd-ii'), 'INVALID_STATUS')
    await expectDomainError(returnList('gd-i', 'x'), 'INVALID_STATUS')
    await expectDomainError(send('gd-iii', hePhaiAdmin), 'INVALID_STATUS')
    await expectDomainError(
      callData('registrations/review', { ids: [gdIi.id], status: 'rejected' }, hePhaiAdmin),
      'INVALID_STATUS',
    )
    await expectDomainError(callData('registrations/cancel', { id: official.id }, hePhaiAdmin), 'INVALID_STATUS')
  })

  it('freezes a finalized giáo đoàn retreat’s registrations', async () => {
    await seedRetreats(closedGiaoDoan())
    const approved = await registered(GD, 'gd-i', 'approved')
    await finalize(GD, gdAdmin)
    await expectDomainError(
      callData('registrations/review', { ids: [approved.id], status: 'rejected' }, gdAdmin),
      'INVALID_STATUS',
    )
  })
})

describe('retreat-org-lists/list', () => {
  beforeEach(async () => {
    await seedRetreats(closedHePhai())
  })

  it('shows a giáo đoàn admin only their org unit', async () => {
    await registered(HP, 'gd-i', 'approved')
    await registered(HP, 'gd-ii', 'approved')
    const result = await listOrgLists({}, gdAdmin)
    expect(result.items.map((item) => item.orgUnit.id)).toEqual(['gd-i'])
    expect(result.items[0]?.list).toBeNull()
    expect(result.accepted).toBeNull()
  })

  it('refuses kiểm soát and a giáo đoàn admin on another giáo đoàn’s retreat', async () => {
    await seedRetreats(closedGiaoDoan({ orgUnitId: 'gd-ii' }))
    await expectDomainError(listOrgLists({}, kiemSoat), 'FORBIDDEN')
    await expectDomainError(
      callData('retreat-org-lists/list', { retreatId: GD }, gdAdmin),
      'FORBIDDEN',
    )
  })

  it('pages the approved attendees of accepted lists in R24 order, without QR tokens', async () => {
    await registered(HP, 'gd-ii', 'approved', { phapDanh: 'B' })
    await registered(HP, 'gd-i', 'approved', { phapDanh: 'C' })
    await registered(HP, 'gd-i', 'approved', { phapDanh: 'A' })
    await registered(HP, 'gd-i', 'rejected', { phapDanh: 'Z' })
    await registered(HP, 'gd-iii', 'approved', { phapDanh: 'NOT ACCEPTED' })
    for (const org of ['gd-i', 'gd-ii']) {
      await send(org, hePhaiAdmin)
      await accept(org)
    }
    await send('gd-iii', hePhaiAdmin)

    const first = await listOrgLists({ includeAccepted: true, limit: 2 })
    expect(first.accepted?.items.map((item) => item.member.phapDanh)).toEqual(['A', 'C'])
    expect(first.accepted?.items[0]).toMatchObject({
      orgUnit: { id: 'gd-i', name: 'Giáo đoàn I', sortOrder: 1 },
      registration: { status: 'approved', participation: null, room: null, orgUnitId: 'gd-i' },
    })
    expect(first.accepted?.items[0]?.registration).not.toHaveProperty('qrToken')
    const second = await listOrgLists({ includeAccepted: true, limit: 2, cursor: first.accepted?.nextCursor })
    expect(second.accepted?.items.map((item) => item.member.phapDanh)).toEqual(['B'])
    expect(second.accepted?.nextCursor).toBeNull()

    await finalize(HP)
    const afterFinalize = await listOrgLists({ includeAccepted: true })
    expect(JSON.stringify(afterFinalize)).not.toMatch(/[0-9a-f]{64}/)
    expect(afterFinalize.accepted?.items.map((item) => item.registration.participation)).toEqual([
      'official',
      'official',
      'official',
    ])
  })

  it('reads accepted attendees and the counts without a full scan of members', async () => {
    await registered(HP, 'gd-i', 'approved')
    await send('gd-i')
    await accept('gd-i')
    const plans = await queryPlansOf('retreat-org-lists/list', { retreatId: HP, includeAccepted: true }, hePhaiAdmin)
    expect(fullTableScans(plans)).toEqual([])
    expect(plans.flat().some((line) => /retreat_registrations_org_status/.test(line))).toBe(true)
  })
})

describe('registrations/set-room (R31)', () => {
  beforeEach(async () => {
    await seedRetreats(closedHePhai())
  })

  it('sets and clears the room of an approved registration, without returning the QR token', async () => {
    const approved = await registered(HP, 'gd-i', 'approved')
    const updated = await callData<RetreatRegistration>(
      'registrations/set-room',
      { id: approved.id, room: '  P.101 ' },
      gdAdmin,
    )
    expect(updated).toMatchObject({ id: approved.id, room: 'P.101', updatedAt: NOW, qrToken: null })
    expect(await registrationRow(approved.id)).toMatchObject({ room: 'P.101', version: 2 })
    const cleared = await callData<RetreatRegistration>('registrations/set-room', { id: approved.id, room: '' }, gdAdmin)
    expect(cleared.room).toBeNull()
  })

  it('works after send and after finalize, and keeps the stored QR token', async () => {
    const approved = await registered(HP, 'gd-i', 'approved')
    await send('gd-i')
    await accept('gd-i')
    await finalize(HP)
    const token = (await registrationRow(approved.id))?.qr_token
    const updated = await callData<RetreatRegistration>(
      'registrations/set-room',
      { id: approved.id, room: 'A2' },
      gdAdmin,
    )
    expect(updated.qrToken).toBeNull()
    expect(await registrationRow(approved.id)).toMatchObject({ room: 'A2', qr_token: token })
  })

  it('refuses a pending registration, a finished retreat and another org unit', async () => {
    const pendingOne = await registered(HP, 'gd-i', 'pending')
    await expectDomainError(
      callData('registrations/set-room', { id: pendingOne.id, room: 'A' }, gdAdmin),
      'INVALID_STATUS',
    )
    const approved = await registered(HP, 'gd-i', 'approved')
    await expectDomainError(
      callData('registrations/set-room', { id: approved.id, room: 'A' }, gdIiAdmin),
      'FORBIDDEN',
    )
    await env.DB.prepare(`UPDATE retreats SET status = 'finished' WHERE id = ?`).bind(HP).run()
    await expectDomainError(
      callData('registrations/set-room', { id: approved.id, room: 'A' }, gdAdmin),
      'INVALID_STATUS',
    )
  })
})

describe('retreat-actions/list (R23, AC24)', () => {
  beforeEach(async () => {
    await seedRetreats(closedHePhai())
    await registered(HP, 'gd-i', 'approved')
    await registered(HP, 'gd-ii', 'approved')
  })

  async function runLifecycle(): Promise<void> {
    await send('gd-i', gdAdmin, '2026-07-25T01:00:00.000Z')
    await returnList('gd-i', 'Thiếu hồ sơ')
    await send('gd-i', gdAdmin, '2026-07-25T05:00:00.000Z')
    await accept('gd-i', secretary, '2026-07-25T06:00:00.000Z')
    await send('gd-ii', hePhaiAdmin, '2026-07-25T07:00:00.000Z')
    await finalize(HP, hePhaiAdmin, '2026-07-25T08:00:00.000Z')
  }

  it('records send / return / accept / finalize with actor, time and note, newest first', async () => {
    await runLifecycle()
    const result = await callData<ListRetreatActionsResult>('retreat-actions/list', { retreatId: HP }, hePhaiAdmin)
    expect(result.items.map((item) => [item.action, item.orgUnitId, item.actor, item.at, item.note])).toEqual([
      ['finalize', null, 'hp-admin', '2026-07-25T08:00:00.000Z', null],
      ['send', 'gd-ii', 'hp-admin', '2026-07-25T07:00:00.000Z', null],
      ['accept', 'gd-i', 'hp-sec', '2026-07-25T06:00:00.000Z', null],
      ['send', 'gd-i', 'gd-admin', '2026-07-25T05:00:00.000Z', null],
      ['return', 'gd-i', 'hp-sec', NOW, 'Thiếu hồ sơ'],
      ['send', 'gd-i', 'gd-admin', '2026-07-25T01:00:00.000Z', null],
    ])
    expect(result.items[0]?.data).toEqual({ officialCount: 1, notOfficialCount: 1 })
    expect(result.items[1]?.data).toEqual({ approvedCount: 1 })
    expect(result.nextCursor).toBeNull()
  })

  it('pages with the cursor and limits a giáo đoàn admin to their part and retreat-wide actions', async () => {
    await runLifecycle()
    const first = await callData<ListRetreatActionsResult>('retreat-actions/list', { retreatId: HP, limit: 4 }, secretary)
    const second = await callData<ListRetreatActionsResult>(
      'retreat-actions/list',
      { retreatId: HP, limit: 4, cursor: first.nextCursor },
      secretary,
    )
    expect([...first.items, ...second.items].map((item) => item.action)).toEqual([
      'finalize',
      'send',
      'accept',
      'send',
      'return',
      'send',
    ])
    expect(second.nextCursor).toBeNull()

    const own = await callData<ListRetreatActionsResult>('retreat-actions/list', { retreatId: HP }, gdAdmin)
    expect(own.items.every((item) => item.orgUnitId === null || item.orgUnitId === 'gd-i')).toBe(true)
    expect(own.items).toHaveLength(5)
    await expectDomainError(callData('retreat-actions/list', { retreatId: HP }, kiemSoat), 'FORBIDDEN')
  })

  it('reads the history through the retreat_actions index', async () => {
    await runLifecycle()
    for (const caller of [hePhaiAdmin, gdAdmin]) {
      const plans = await queryPlansOf('retreat-actions/list', { retreatId: HP }, caller)
      expect(fullTableScans(plans)).toEqual([])
      expect(plans.flat().some((line) => /retreat_actions_retreat/.test(line))).toBe(true)
    }
  })
})
