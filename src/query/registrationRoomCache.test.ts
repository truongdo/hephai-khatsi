import { describe, expect, it } from 'vitest'
import type { ListOrgListsResult, AcceptedAttendee } from '#/repositories/retreatOrgListRepo'
import type { RegistrationListResult } from '#/repositories/retreatRegistrationRepo'
import { makeListItem, makeRegistration } from '#/test/retreatRegistrationFixtures'
import { withRoomInRegistrationList, withRoomInSummary } from './registrationRoomCache'

const update = { id: 'reg-2', room: 'A101', updatedAt: '2026-08-01T00:00:00.000Z' }

function attendee(id: string): AcceptedAttendee {
  return {
    registration: {
      id,
      room: null,
      status: 'approved',
      participation: null,
      orgUnitId: 'gd-i',
      updatedAt: '2026-07-20T10:00:00.000Z',
    },
    member: {
      id: `m-${id}`,
      phapDanh: null,
      theDanh: null,
      sanghaType: 'tang',
      giaoPhamHePhaiRank: null,
      thoGioiTyKheoYear: null,
      haLap: null,
    },
    orgUnit: { id: 'gd-i', name: 'Giáo đoàn I', sortOrder: 1 },
  }
}

describe('withRoomInSummary', () => {
  const page = (ids: string[]): ListOrgListsResult => ({
    items: [],
    notAcceptedOrgUnits: [],
    acceptedListCount: 1,
    accepted: { items: ids.map(attendee), nextCursor: null },
  })

  it('sets the room on the registration and keeps untouched pages', () => {
    const data = { pages: [page(['reg-1']), page(['reg-2'])], pageParams: [undefined, 'c1'] }
    const next = withRoomInSummary(data, update)
    expect(next?.pages[1]?.accepted?.items[0]?.registration).toMatchObject({
      id: 'reg-2',
      room: 'A101',
      updatedAt: update.updatedAt,
    })
    expect(next?.pages[0]).toBe(data.pages[0])
  })

  it('passes missing data through', () => {
    expect(withRoomInSummary(undefined, update)).toBeUndefined()
  })
})

describe('withRoomInRegistrationList', () => {
  const page = (ids: string[]): RegistrationListResult => ({
    items: ids.map((id) => makeListItem(makeRegistration({ id, status: 'approved' }))),
    nextCursor: null,
    stats: null,
  })

  it('sets the room on the row only', () => {
    const data = { pages: [page(['reg-1', 'reg-2'])], pageParams: [undefined] }
    const next = withRoomInRegistrationList(data, update)
    expect(next?.pages[0]?.items.map((item) => item.registration.room)).toEqual([null, 'A101'])
    expect(next?.pages[0]?.items[0]).toBe(data.pages[0]?.items[0])
  })
})
