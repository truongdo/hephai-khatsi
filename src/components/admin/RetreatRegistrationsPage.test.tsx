import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminClaimState } from '#/auth/useAdminClaim'
import { DomainError } from '#/domain/errors'
import type { Retreat } from '#/domain/retreat'
import { m } from '#/paraglide/messages'
import type {
  ListRegistrationsInput,
  RegistrationListItem,
} from '#/repositories/retreatRegistrationRepo'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import {
  makeListItem,
  makeRegistration,
  makeStats,
  sampleRetreat,
} from '#/test/retreatRegistrationFixtures'
import { theme } from '../../theme'
import { RetreatRegistrationsPage } from './RetreatRegistrationsPage'

const mocks = vi.hoisted(() => ({
  repo: {
    list: vi.fn(),
    review: vi.fn(),
    cancel: vi.fn(),
    create: vi.fn(),
    searchMembers: vi.fn(),
    getById: vi.fn(),
  },
  state: {
    claim: null as unknown as AdminClaimState,
    retreat: null as unknown as Retreat,
    orgUnits: [] as { id: string; name: string }[],
    items: [] as RegistrationListItem[],
  },
}))

vi.mock('#/repositories/retreatRegistrationRepo', () => ({
  retreatRegistrationRepo: mocks.repo,
}))

vi.mock('#/auth/useAdminClaim', () => ({ useAdminClaim: () => mocks.state.claim }))

// Same retreat the shell already loaded; org units for the hệ phái filter.
vi.mock('#/query/adminQueries', () => ({
  retreatQuery: (id: string) => ({
    queryKey: ['admin', 'retreat', id],
    queryFn: async () => mocks.state.retreat,
    staleTime: 0,
  }),
  orgUnitsQuery: () => ({
    queryKey: ['admin', 'orgUnits'],
    queryFn: async () => mocks.state.orgUnits,
    staleTime: 0,
  }),
}))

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

const gdAdmin: AdminClaimState = {
  status: 'admin',
  uid: 'admin-uid',
  role: 'giao_doan_admin',
  orgUnitId: 'gd-i',
}
const hePhaiAdmin: AdminClaimState = {
  status: 'admin',
  uid: 'admin-uid',
  role: 'he_phai_admin',
  orgUnitId: null,
}

const pendingA = makeListItem(
  makeRegistration({ id: 'reg-a', memberId: 'm1', status: 'pending', extraAnswers: { note: 'Xe khách' } }),
)
const pendingWarned = makeListItem(
  makeRegistration({ id: 'reg-b', memberId: 'm2', status: 'pending', registeredVia: 'proxy', registeredBy: 'admin-uid' }),
  {
    member: {
      phapDanh: 'Giác Hạnh',
      theDanh: 'Trần Văn B',
      dienThoai: '0912000455',
      giaoPhamHePhaiRank: 'sa_di',
      thoGioiTyKheoYear: null,
      haLap: 12,
    },
    warnings: ['insufficient_giao_pham', 'insufficient_ha_lap'],
  },
)
const approvedC = makeListItem(
  makeRegistration({ id: 'reg-c', memberId: 'm3', status: 'approved', approvedBy: 'admin-uid' }),
  { member: { phapDanh: 'Giác Tịnh', theDanh: null, haLap: 20, thoGioiTyKheoYear: 2001 } },
)
const rejectedD = makeListItem(
  makeRegistration({ id: 'reg-d', memberId: 'm4', status: 'rejected', rejectionReason: 'Đủ chỉ tiêu' }),
  { member: { phapDanh: 'Giác Thiện', theDanh: null, haLap: null, thoGioiTyKheoYear: 2010 } },
)
const ALL_ITEMS = [pendingA, pendingWarned, approvedC, rejectedD]
const STATS = makeStats({ total: 58, pending: 9, approved: 47, rejected: 6 })

beforeAll(stubMantineBrowserApis)

beforeEach(() => {
  mocks.state.claim = gdAdmin
  mocks.state.retreat = sampleRetreat
  mocks.state.orgUnits = []
  mocks.state.items = ALL_ITEMS
  mocks.repo.list.mockReset()
  mocks.repo.list.mockImplementation(async (input: ListRegistrationsInput) => ({
    items: mocks.state.items.filter(
      (item) =>
        (!input.warningsOnly || item.warnings.length > 0) &&
        (!input.status || item.registration.status === input.status),
    ),
    nextCursor: null,
    stats: STATS,
  }))
  mocks.repo.review.mockReset()
  mocks.repo.review.mockResolvedValue([])
  mocks.repo.cancel.mockReset()
  mocks.repo.cancel.mockResolvedValue({})
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MantineProvider theme={theme} defaultColorScheme="light">
        <RetreatRegistrationsPage retreatId="r1" />
      </MantineProvider>
    </QueryClientProvider>,
  )
}

async function rowOf(name: string): Promise<HTMLElement> {
  const link = await screen.findByRole('link', { name })
  return link.closest('tr') as HTMLElement
}

const lastListInput = (): ListRegistrationsInput => mocks.repo.list.mock.lastCall![0]

describe('RetreatRegistrationsPage list (AC15)', () => {
  it('shows the stats and every column of a row from one list request', async () => {
    renderPage()

    const rowA = await rowOf('Giác Minh')
    for (const count of ['58', '9', '47', '6']) expect(screen.getByText(count)).toBeTruthy()
    expect(within(rowA).getByRole('link', { name: 'Giác Minh' }).getAttribute('href')).toBe(
      '/admin/members/m1',
    )
    expect(within(rowA).getByText('Lê Văn A · 0903…112')).toBeTruthy()
    expect(within(rowA).getByText('Tỳ-kheo')).toBeTruthy()
    expect(within(rowA).getByText('1992')).toBeTruthy()
    expect(within(rowA).getByText('34')).toBeTruthy()
    expect(within(rowA).getByText('Xe khách')).toBeTruthy()
    expect(within(rowA).getByText(m.admin_retreat_registrations_registered_via_self())).toBeTruthy()
    expect(within(rowA).getByText(m.admin_retreat_registrations_status_pending())).toBeTruthy()

    const rowB = await rowOf('Giác Hạnh')
    expect(
      within(rowB).getByText(m.admin_retreat_registrations_registered_via_proxy()),
    ).toBeTruthy()

    const rowD = await rowOf('Giác Thiện')
    expect(
      within(rowD).getByText(m.admin_retreat_registrations_reason({ reason: 'Đủ chỉ tiêu' })),
    ).toBeTruthy()

    // Member data comes with the list: one request, no per-row fetch, standard order.
    expect(mocks.repo.list).toHaveBeenCalledTimes(1)
    expect(mocks.repo.list).toHaveBeenCalledWith(expect.objectContaining({ retreatId: 'r1' }))
    expect(lastListInput()).not.toHaveProperty('sort')
  })

  it('sorts by a column header through the Worker', async () => {
    const user = userEvent.setup()
    renderPage()
    await rowOf('Giác Minh')

    await user.click(screen.getByRole('columnheader', { name: new RegExp(m.retreat_review_col_ha_lap()) }))

    await waitFor(() =>
      expect(lastListInput()).toMatchObject({ sort: 'haLap', sortDir: 'asc' }),
    )
  })

  it('shows the empty state', async () => {
    mocks.state.items = []
    renderPage()

    expect(await screen.findByText(m.admin_table_empty())).toBeTruthy()
  })

  it('shows the error with a retry that loads the list again', async () => {
    const user = userEvent.setup()
    mocks.repo.list.mockRejectedValueOnce(new Error('boom'))
    renderPage()

    expect((await screen.findByRole('alert')).textContent).toContain(m.admin_error_load())
    await user.click(screen.getByRole('button', { name: m.retreat_review_retry() }))

    expect(await rowOf('Giác Minh')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('loads the next page with the cursor when the sentinel is reached', async () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
        observe() {
          this.callback([{ isIntersecting: true }])
        }
        disconnect() {}
      },
    )
    mocks.repo.list
      .mockResolvedValueOnce({ items: [pendingA], nextCursor: 'cursor-1', stats: STATS })
      .mockResolvedValueOnce({ items: [approvedC], nextCursor: null, stats: STATS })
    renderPage()

    await rowOf('Giác Tịnh')
    expect(mocks.repo.list).toHaveBeenLastCalledWith(expect.objectContaining({ cursor: 'cursor-1' }))
    expect(screen.getByRole('link', { name: 'Giác Minh' })).toBeTruthy()
  })
})

describe('RetreatRegistrationsPage filters', () => {
  it('filters people with warnings (AC16) and they can still be approved', async () => {
    const user = userEvent.setup()
    renderPage()
    await rowOf('Giác Minh')
    expect(screen.getAllByText(m.retreat_review_warning_insufficient_giao_pham())).toHaveLength(1)

    await user.click(screen.getByRole('checkbox', { name: m.retreat_review_filter_warnings_only() }))

    await waitFor(() => expect(lastListInput()).toMatchObject({ warningsOnly: true }))
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Giác Minh' })).toBeNull())
    const rowB = await rowOf('Giác Hạnh')
    expect(within(rowB).getByText(m.retreat_review_warning_insufficient_giao_pham())).toBeTruthy()
    expect(within(rowB).getByText(m.retreat_review_warning_insufficient_ha_lap())).toBeTruthy()

    await user.click(within(rowB).getByRole('button', { name: m.admin_retreat_registrations_approve() }))

    await waitFor(() =>
      expect(mocks.repo.review).toHaveBeenCalledWith({
        ids: ['reg-b'],
        status: 'approved',
        rejectionReason: null,
      }),
    )
  })

  it('filters by status', async () => {
    const user = userEvent.setup()
    renderPage()
    await rowOf('Giác Minh')

    await user.click(screen.getByRole('combobox', { name: m.admin_retreat_registrations_col_status() }))
    await user.click(
      await screen.findByRole('option', {
        name: m.admin_retreat_registrations_status_approved(),
        hidden: true,
      }),
    )

    await waitFor(() => expect(lastListInput()).toMatchObject({ status: 'approved' }))
    expect(await rowOf('Giác Tịnh')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Giác Minh' })).toBeNull()
  })

  it('searches after a pause, not on every keystroke', async () => {
    const user = userEvent.setup()
    renderPage()
    await rowOf('Giác Minh')

    await user.type(screen.getByRole('textbox', { name: m.retreat_review_filter_search_placeholder() }), 'Hạnh')

    await waitFor(() => expect(lastListInput()).toMatchObject({ q: 'Hạnh' }))
    const queries = mocks.repo.list.mock.calls.map(([input]) => input.q)
    expect(queries.filter(Boolean)).toEqual(['Hạnh'])
  })

  it('has no org unit filter or column for a giáo đoàn admin (AC18: the Worker scopes)', async () => {
    renderPage()
    await rowOf('Giác Minh')

    expect(screen.queryByRole('columnheader', { name: m.retreat_review_col_org_unit() })).toBeNull()
    expect(screen.queryByRole('combobox', { name: m.retreat_review_col_org_unit() })).toBeNull()
  })

  it('lets hệ phái filter a hệ phái retreat by giáo đoàn', async () => {
    const user = userEvent.setup()
    mocks.state.claim = hePhaiAdmin
    mocks.state.retreat = { ...sampleRetreat, type: 'he_phai', orgUnitId: null }
    mocks.state.orgUnits = [
      { id: 'gd-i', name: 'Giáo đoàn I' },
      { id: 'gd-ii', name: 'Giáo đoàn II' },
    ]
    renderPage()
    const rowA = await rowOf('Giác Minh')

    expect(screen.getByRole('columnheader', { name: new RegExp(m.retreat_review_col_org_unit()) })).toBeTruthy()
    expect(within(rowA).getByText('Giáo đoàn I')).toBeTruthy()

    await user.click(screen.getByRole('combobox', { name: m.retreat_review_col_org_unit() }))
    await user.click(await screen.findByRole('option', { name: 'Giáo đoàn II', hidden: true }))

    await waitFor(() => expect(lastListInput()).toMatchObject({ orgUnitId: 'gd-ii' }))
  })
})

describe('RetreatRegistrationsPage review (AC17)', () => {
  it('approves one pending registration and loads the list again', async () => {
    const user = userEvent.setup()
    renderPage()
    const rowA = await rowOf('Giác Minh')

    await user.click(within(rowA).getByRole('button', { name: m.admin_retreat_registrations_approve() }))

    await waitFor(() =>
      expect(mocks.repo.review).toHaveBeenCalledWith({
        ids: ['reg-a'],
        status: 'approved',
        rejectionReason: null,
      }),
    )
    await waitFor(() => expect(mocks.repo.list).toHaveBeenCalledTimes(2))
  })

  it('rejects with an optional reason', async () => {
    const user = userEvent.setup()
    renderPage()
    const rowA = await rowOf('Giác Minh')

    await user.click(within(rowA).getByRole('button', { name: m.admin_retreat_registrations_reject() }))
    const dialog = await screen.findByRole('dialog')
    await user.type(
      within(dialog).getByRole('textbox', { name: m.admin_retreat_registrations_reject_reason_label() }),
      '  Hết chỗ ',
    )
    await user.click(
      within(dialog).getByRole('button', { name: m.admin_retreat_registrations_reject_confirm() }),
    )

    await waitFor(() =>
      expect(mocks.repo.review).toHaveBeenCalledWith({
        ids: ['reg-a'],
        status: 'rejected',
        rejectionReason: 'Hết chỗ',
      }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('changes a decision: approved goes back to pending', async () => {
    const user = userEvent.setup()
    renderPage()
    const rowC = await rowOf('Giác Tịnh')

    expect(within(rowC).queryByRole('button', { name: m.admin_retreat_registrations_approve() })).toBeNull()
    await user.click(within(rowC).getByRole('button', { name: m.retreat_review_change() }))
    await user.click(await screen.findByRole('menuitem', { name: m.retreat_review_reset() }))

    await waitFor(() =>
      expect(mocks.repo.review).toHaveBeenCalledWith({
        ids: ['reg-c'],
        status: 'pending',
        rejectionReason: null,
      }),
    )
  })

  it('changes a decision: rejected can be approved', async () => {
    const user = userEvent.setup()
    renderPage()
    const rowD = await rowOf('Giác Thiện')

    await user.click(within(rowD).getByRole('button', { name: m.retreat_review_change() }))
    await user.click(
      await screen.findByRole('menuitem', { name: m.admin_retreat_registrations_approve() }),
    )

    await waitFor(() =>
      expect(mocks.repo.review).toHaveBeenCalledWith({
        ids: ['reg-d'],
        status: 'approved',
        rejectionReason: null,
      }),
    )
  })

  it('approves the selected rows in one request', async () => {
    const user = userEvent.setup()
    renderPage()
    await rowOf('Giác Minh')

    await user.click(screen.getByRole('checkbox', { name: m.retreat_review_select_aria({ name: 'Giác Minh' }) }))
    await user.click(screen.getByRole('checkbox', { name: m.retreat_review_select_aria({ name: 'Giác Hạnh' }) }))
    const bar = screen.getByText(m.admin_bulk_selected({ count: 2 })).parentElement as HTMLElement
    await user.click(within(bar).getByRole('button', { name: m.admin_retreat_registrations_approve() }))

    await waitFor(() => expect(mocks.repo.review).toHaveBeenCalledTimes(1))
    expect(mocks.repo.review).toHaveBeenCalledWith({
      ids: ['reg-a', 'reg-b'],
      status: 'approved',
      rejectionReason: null,
    })
    await waitFor(() => expect(screen.queryByText(m.admin_bulk_selected({ count: 2 }))).toBeNull())
  })

  it('rejects the selected rows with one reason', async () => {
    const user = userEvent.setup()
    renderPage()
    await rowOf('Giác Minh')

    await user.click(screen.getByRole('checkbox', { name: m.retreat_review_select_all_aria() }))
    const bar = screen.getByText(m.admin_bulk_selected({ count: 4 })).parentElement as HTMLElement
    await user.click(within(bar).getByRole('button', { name: m.admin_retreat_registrations_reject() }))
    const dialog = await screen.findByRole('dialog')
    await user.click(
      within(dialog).getByRole('button', { name: m.admin_retreat_registrations_reject_confirm() }),
    )

    await waitFor(() =>
      expect(mocks.repo.review).toHaveBeenCalledWith({
        ids: ['reg-a', 'reg-b', 'reg-c', 'reg-d'],
        status: 'rejected',
        rejectionReason: null,
      }),
    )
  })

  it('tells the user when the org list is already sent (Worker INVALID_STATUS)', async () => {
    const user = userEvent.setup()
    mocks.repo.review.mockRejectedValue(new DomainError('INVALID_STATUS', 'Org list already sent'))
    renderPage()
    const rowA = await rowOf('Giác Minh')

    await user.click(within(rowA).getByRole('button', { name: m.admin_retreat_registrations_approve() }))

    expect((await screen.findByRole('alert')).textContent).toBe(m.retreat_review_error_locked())
    // The row is usable again and the raw message is never shown.
    expect(within(rowA).getByRole('button', { name: m.admin_retreat_registrations_approve() })).toBeTruthy()
    expect(screen.queryByText('Org list already sent')).toBeNull()
  })
})

describe('RetreatRegistrationsPage cancel', () => {
  it('cancels a registration after confirming', async () => {
    const user = userEvent.setup()
    renderPage()
    await rowOf('Giác Minh')

    await user.click(screen.getByRole('button', { name: m.retreat_review_cancel_aria({ name: 'Giác Minh' }) }))
    const dialog = await screen.findByRole('dialog')
    expect(mocks.repo.cancel).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: m.retreat_review_cancel_confirm() }))

    await waitFor(() => expect(mocks.repo.cancel).toHaveBeenCalledWith('reg-a'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('keeps the dialog open with the error when the Worker refuses', async () => {
    const user = userEvent.setup()
    mocks.repo.cancel.mockRejectedValue(new DomainError('INVALID_STATUS', 'locked'))
    renderPage()
    await rowOf('Giác Minh')

    await user.click(screen.getByRole('button', { name: m.retreat_review_cancel_aria({ name: 'Giác Minh' }) }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: m.retreat_review_cancel_confirm() }))

    expect((await within(dialog).findByRole('alert')).textContent).toBe(m.retreat_review_error_locked())
  })
})

describe('RetreatRegistrationsPage proxy entry', () => {
  it('offers proxy registration when the retreat allows it', async () => {
    renderPage()
    await rowOf('Giác Minh')

    expect(
      screen.getByRole('button', { name: m.admin_retreat_registrations_proxy_title() }),
    ).toBeTruthy()
  })

  it('hides it when only members register themselves', async () => {
    mocks.state.retreat = { ...sampleRetreat, quyenDangKy: 'tu_dang_ky' }
    renderPage()
    await rowOf('Giác Minh')

    expect(
      screen.queryByRole('button', { name: m.admin_retreat_registrations_proxy_title() }),
    ).toBeNull()
  })
})
