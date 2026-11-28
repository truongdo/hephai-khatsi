import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthClaims } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import type { OrgListStatus, RetreatOrgList } from '#/domain/retreatOrgList'
import { m } from '#/paraglide/messages'
import type {
  AcceptedAttendee,
  ListOrgListsResult,
  OrgListSummaryItem,
} from '#/repositories/retreatOrgListRepo'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { makeRegistration, sampleRetreat } from '#/test/retreatRegistrationFixtures'
import { theme } from '../../../../theme'
import { RetreatSummaryBody } from './RetreatSummaryBody'

const mocks = vi.hoisted(() => ({
  repo: {
    list: vi.fn(),
    accept: vi.fn(),
    returnList: vi.fn(),
    finalize: vi.fn(),
    setRoom: vi.fn(),
  },
}))

vi.mock('#/repositories/retreatOrgListRepo', () => ({ retreatOrgListRepo: mocks.repo }))

vi.mock('@tanstack/react-router', () => {
  const Link = ({
    children,
    to,
    params,
  }: {
    children: React.ReactNode
    to: string
    params?: { id: string }
  }) => <a href={params?.id ? to.replace('$id', params.id) : to}>{children}</a>
  return { Link, createLink: () => Link }
})

const retreat: Retreat = { ...sampleRetreat, type: 'he_phai', orgUnitId: null, status: 'closed' }
const secretary: AuthClaims = { role: 'he_phai_secretary', orgUnitId: null }

function orgList(orgUnitId: string, status: OrgListStatus): RetreatOrgList {
  return {
    retreatId: 'r1',
    orgUnitId,
    status,
    sentBy: 'gd-uid',
    sentAt: '2026-08-01T03:00:00.000Z',
    approvedCount: 3,
    returnNote: null,
    decidedBy: null,
    decidedAt: null,
    version: 1,
  }
}

function orgItem(id: string, name: string, status: OrgListStatus | null): OrgListSummaryItem {
  return {
    orgUnit: { id, name, sortOrder: 1 },
    list: status ? orgList(id, status) : null,
    registrationCount: 4,
    approvedCount: 3,
    pendingCount: 0,
  }
}

const attendee: AcceptedAttendee = {
  registration: {
    id: 'reg-1',
    room: null,
    status: 'approved',
    participation: null,
    orgUnitId: 'gd-iii',
    updatedAt: '2026-08-01T03:00:00.000Z',
  },
  member: {
    id: 'm1',
    phapDanh: 'Giác Minh',
    theDanh: 'Lê Văn A',
    sanghaType: 'tang',
    giaoPhamHePhaiRank: 'ty_kheo',
    thoGioiTyKheoYear: 1992,
    haLap: 34,
  },
  orgUnit: { id: 'gd-iii', name: 'Giáo đoàn III', sortOrder: 3 },
}

const summaryResult: ListOrgListsResult = {
  items: [
    orgItem('gd-i', 'Giáo đoàn I', 'da_gui'),
    orgItem('gd-ii', 'Giáo đoàn II', null),
    orgItem('gd-iii', 'Giáo đoàn III', 'da_nhan'),
  ],
  notAcceptedOrgUnits: [
    { id: 'gd-i', name: 'Giáo đoàn I', status: 'da_gui' },
    { id: 'gd-ii', name: 'Giáo đoàn II', status: 'chua_gui' },
  ],
  acceptedListCount: 1,
  accepted: { items: [attendee], nextCursor: null },
}

function renderBody(options: { retreat?: Retreat; result?: ListOrgListsResult } = {}) {
  mocks.repo.list.mockResolvedValue(options.result ?? summaryResult)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme}>
        <RetreatSummaryBody retreat={options.retreat ?? retreat} claims={secretary} />
      </MantineProvider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

const rowOf = async (name: string) => {
  const orgTable = await screen.findByRole('table', { name: m.retreat_orglist_org_table_aria() })
  const cell = await within(orgTable).findByRole('cell', { name })
  return within(cell.closest('tr') as HTMLElement)
}

beforeAll(stubMantineBrowserApis)

beforeEach(() => {
  for (const fn of Object.values(mocks.repo)) fn.mockReset()
  mocks.repo.accept.mockResolvedValue(orgList('gd-i', 'da_nhan'))
  mocks.repo.returnList.mockResolvedValue(orgList('gd-i', 'da_tra_lai'))
  mocks.repo.finalize.mockResolvedValue({ retreat: { ...retreat, status: 'finalized' }, officialCount: 3, notOfficialCount: 0 })
  mocks.repo.setRoom.mockResolvedValue(makeRegistration({ id: 'reg-1', status: 'approved', room: 'A101' }))
})

afterEach(cleanup)

describe('RetreatSummaryBody', () => {
  it('loads the table and the accepted list in one request', async () => {
    renderBody()

    await screen.findByRole('cell', { name: 'Giáo đoàn I' })
    expect(mocks.repo.list).toHaveBeenCalledTimes(1)
    expect(mocks.repo.list).toHaveBeenCalledWith(
      expect.objectContaining({ retreatId: 'r1', includeAccepted: true }),
    )
    expect(screen.getByRole('link', { name: 'Giác Minh' })).toBeTruthy()
  })

  it('offers Nhận / Trả lại by list status', async () => {
    renderBody()

    const sent = await rowOf('Giáo đoàn I')
    expect(sent.getByText(m.retreat_orglist_status_da_gui())).toBeTruthy()
    expect(sent.getByRole('button', { name: m.retreat_orglist_accept() })).toBeTruthy()
    expect(sent.getByRole('button', { name: m.retreat_orglist_return() })).toBeTruthy()

    const unsent = await rowOf('Giáo đoàn II')
    expect(unsent.getByText(m.retreat_orglist_status_chua_gui())).toBeTruthy()
    expect(unsent.queryByRole('button', { name: m.retreat_orglist_accept() })).toBeNull()
    expect(unsent.queryByRole('button', { name: m.retreat_orglist_return() })).toBeNull()

    const accepted = await rowOf('Giáo đoàn III')
    expect(accepted.queryByRole('button', { name: m.retreat_orglist_accept() })).toBeNull()
    expect(accepted.getByRole('button', { name: m.retreat_orglist_return() })).toBeTruthy()
  })

  it('accepts a sent list', async () => {
    const user = renderBody()
    await user.click((await rowOf('Giáo đoàn I')).getByRole('button', { name: m.retreat_orglist_accept() }))
    await vi.waitFor(() =>
      expect(mocks.repo.accept).toHaveBeenCalledWith({ retreatId: 'r1', orgUnitId: 'gd-i' }),
    )
  })

  it('returns a list only with a note', async () => {
    const user = renderBody()
    await user.click((await rowOf('Giáo đoàn I')).getByRole('button', { name: m.retreat_orglist_return() }))

    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: m.retreat_orglist_return_confirm() })
    expect((confirm as HTMLButtonElement).disabled).toBe(true)

    await user.type(within(dialog).getByRole('textbox'), 'Thiếu 2 người')
    await user.click(confirm)
    await vi.waitFor(() =>
      expect(mocks.repo.returnList).toHaveBeenCalledWith({
        retreatId: 'r1',
        orgUnitId: 'gd-i',
        note: 'Thiếu 2 người',
      }),
    )
  })

  it('lists the Giáo đoàn that are not accepted before finalizing', async () => {
    const user = renderBody()
    await user.click(await screen.findByRole('button', { name: m.retreat_orglist_finalize() }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(m.retreat_orglist_finalize_not_accepted())).toBeTruthy()
    const names = within(dialog).getAllByRole('listitem').map((item) => item.textContent)
    expect(names).toEqual(['Giáo đoàn I', 'Giáo đoàn II'])

    await user.click(within(dialog).getByRole('button', { name: m.retreat_orglist_finalize_confirm() }))
    await vi.waitFor(() => expect(mocks.repo.finalize).toHaveBeenCalledWith({ retreatId: 'r1' }))
  })

  it('disables finalizing until a list is accepted', async () => {
    renderBody({
      result: { ...summaryResult, acceptedListCount: 0, accepted: { items: [], nextCursor: null } },
    })

    const button = await screen.findByRole('button', { name: m.retreat_orglist_finalize() })
    expect((button as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(m.retreat_orglist_block_none_accepted())).toBeTruthy()
  })

  it('offers no decisions once the list is finalized', async () => {
    renderBody({ retreat: { ...retreat, status: 'finalized' } })

    await screen.findByRole('cell', { name: 'Giáo đoàn I' })
    expect(screen.queryByRole('button', { name: m.retreat_orglist_finalize() })).toBeNull()
    expect(screen.queryByRole('button', { name: m.retreat_orglist_accept() })).toBeNull()
    expect(screen.queryByRole('button', { name: m.retreat_orglist_return() })).toBeNull()
  })

  it('saves the room when the field loses focus', async () => {
    const user = renderBody()
    const input = await screen.findByRole('textbox', {
      name: m.retreat_orglist_room_aria({ name: 'Giác Minh' }),
    })

    await user.type(input, ' A101 ')
    await user.tab()

    await vi.waitFor(() => expect(mocks.repo.setRoom).toHaveBeenCalledWith({ id: 'reg-1', room: 'A101' }))
    expect(mocks.repo.setRoom).toHaveBeenCalledTimes(1)
  })

  it('shows the room as text once the retreat is finished', async () => {
    renderBody({ retreat: { ...retreat, status: 'finished' } })

    await screen.findByRole('cell', { name: 'Giáo đoàn I' })
    expect(
      screen.queryByRole('textbox', { name: m.retreat_orglist_room_aria({ name: 'Giác Minh' }) }),
    ).toBeNull()
  })
})
