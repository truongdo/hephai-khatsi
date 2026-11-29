import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminClaimState } from '#/auth/useAdminClaim'
import {
  DEFAULT_RETREAT_CERTIFICATE,
  DEFAULT_RETREAT_DOI_TUONG,
  type Retreat,
} from '#/domain/retreat'
import { m } from '#/paraglide/messages'
import { closeRetreat } from '#/use-cases/closeRetreat'
import { openRetreat } from '#/use-cases/openRetreat'
import { theme } from '../../../../theme'
import { RetreatDetailShell } from './RetreatDetailShell'

const hePhaiRetreat: Retreat = {
  id: 'r1',
  type: 'he_phai',
  orgUnitId: null,
  name: 'Khóa tu Truyền thống 2027',
  diaDiem: 'Tổ đình Minh Đăng Quang',
  loai: 'truyen_thong',
  code: 'abc123',
  doiTuong: { ...DEFAULT_RETREAT_DOI_TUONG },
  participatingOrgUnitIds: 'all',
  certificate: { ...DEFAULT_RETREAT_CERTIFICATE },
  finalizedAt: null,
  finishedAt: null,
  thoiGianBatDau: '2027-01-04T17:00:00.000Z',
  thoiGianKetThuc: '2027-01-15T16:59:59.000Z',
  dangKyMoTu: '2026-11-30T17:00:00.000Z',
  dangKyDongLuc: '2026-12-20T16:59:59.000Z',
  extraFields: [],
  quyenDangKy: 'both',
  status: 'open',
  createdBy: 'admin-uid',
  createdAt: '2026-07-19T10:00:00.000Z',
  updatedAt: '2026-07-19T10:00:00.000Z',
}

const giaoDoanRetreat: Retreat = {
  ...hePhaiRetreat,
  id: 'r2',
  type: 'giao_doan',
  orgUnitId: 'gd-i',
  name: 'Sống chung tu học',
}

let retreatFixture: Retreat = hePhaiRetreat

const useAdminClaimMock = vi.fn<() => AdminClaimState>()

vi.mock('#/auth/useAdminClaim', () => ({
  useAdminClaim: () => useAdminClaimMock(),
}))

vi.mock('@tanstack/react-router', () => {
  const Link = ({
    children,
    to,
    params,
    activeProps: _activeProps,
    ...props
  }: {
    children: React.ReactNode
    to: string
    params?: { id: string }
    activeProps?: unknown
  }) => (
    <a
      href={params?.id && to.includes('$id') ? to.replace('$id', params.id) : to}
      {...props}
    >
      {children}
    </a>
  )
  return {
    Link,
    createLink: () => Link,
    Outlet: () => <div data-testid="tab-body" />,
  }
})

vi.mock('#/query/adminQueries', () => ({
  retreatQuery: (id: string) => ({
    queryKey: ['admin', 'retreat', id],
    queryFn: async () => retreatFixture,
    staleTime: 0,
  }),
  orgUnitsQuery: () => ({
    queryKey: ['admin', 'orgUnits'],
    queryFn: async () => [
      {
        id: 'gd-i',
        code: 'I',
        name: 'Giáo đoàn I',
        kind: 'giao_doan',
        order: 1,
        allowsTang: true,
        allowsNi: true,
      },
    ],
    staleTime: 0,
  }),
}))

vi.mock('#/use-cases/openRetreat', () => ({ openRetreat: vi.fn() }))
vi.mock('#/use-cases/closeRetreat', () => ({ closeRetreat: vi.fn() }))
vi.mock('#/use-cases/ensureRetreatRegistrationInvite', () => ({
  ensureRetreatRegistrationInvite: vi.fn(),
}))

const openRetreatMock = vi.mocked(openRetreat)
const closeRetreatMock = vi.mocked(closeRetreat)

beforeAll(() => {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver =
    ResizeObserverMock as unknown as typeof ResizeObserver

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

beforeEach(() => {
  retreatFixture = hePhaiRetreat
  openRetreatMock.mockReset()
  closeRetreatMock.mockReset()
  closeRetreatMock.mockResolvedValue({ ...hePhaiRetreat, status: 'closed' })
  openRetreatMock.mockResolvedValue({ ...hePhaiRetreat, status: 'open' })
  useAdminClaimMock.mockReturnValue({
    status: 'admin',
    uid: 'admin-uid',
    role: 'he_phai_secretary',
    orgUnitId: null,
  })
})

function renderShell(retreatId = 'r1') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme} defaultColorScheme="light">
        <RetreatDetailShell retreatId={retreatId} />
      </MantineProvider>
    </QueryClientProvider>,
  )
}

const tabNames = () =>
  screen
    .getByRole('navigation', { name: m.retreat_form_tabs_aria() })
    .querySelectorAll('a')

const stepElement = (status: string) =>
  document.querySelector(`[data-status="${status}"]`) as HTMLElement

describe('RetreatDetailShell', () => {
  it('shows header, step bar and tab links to the contract routes', async () => {
    renderShell()
    expect(
      await screen.findByRole('heading', { name: 'Khóa tu Truyền thống 2027' }),
    ).toBeTruthy()
    expect(screen.getByText(m.admin_retreats_status_open())).toBeTruthy()
    expect(screen.getByText(/Hệ phái · 05\/01\/2027 – 15\/01\/2027 · Tổ đình Minh Đăng Quang/)).toBeTruthy()
    expect(screen.getByTestId('tab-body')).toBeTruthy()

    const hrefs = Array.from(tabNames()).map((link) => link.getAttribute('href'))
    expect(hrefs).toEqual([
      '/admin/retreats/r1/registrations',
      '/admin/retreats/r1/summary',
      '/admin/retreats/r1/cards',
      '/admin/retreats/r1/attendance',
      '/admin/retreats/r1/finish',
    ])
    expect(screen.getByRole('link', { name: m.retreat_form_detail_edit() }).getAttribute('href')).toBe(
      '/admin/retreats/r1/edit',
    )
  })

  it('shows the Tổng hợp tab to hệ phái users on a hệ phái retreat', async () => {
    renderShell()
    await screen.findByRole('heading', { name: 'Khóa tu Truyền thống 2027' })
    expect(screen.getByRole('link', { name: m.retreat_form_tab_summary() })).toBeTruthy()
  })

  describe('giao_doan_admin', () => {
    beforeEach(() => {
      useAdminClaimMock.mockReturnValue({
        status: 'admin',
        uid: 'gd-uid',
        role: 'giao_doan_admin',
        orgUnitId: 'gd-i',
      })
    })

    it('hides the Tổng hợp tab and the edit / status actions on a hệ phái retreat', async () => {
      renderShell()
      await screen.findByRole('heading', { name: 'Khóa tu Truyền thống 2027' })
      expect(screen.queryByRole('link', { name: m.retreat_form_tab_summary() })).toBeNull()
      expect(screen.getByRole('link', { name: m.retreat_form_tab_registrations() })).toBeTruthy()
      expect(screen.queryByRole('link', { name: m.retreat_form_detail_edit() })).toBeNull()
      expect(screen.queryByRole('button', { name: m.admin_retreats_close() })).toBeNull()
      expect(screen.getByRole('button', { name: m.admin_retreat_registrations_copy_link() })).toBeTruthy()
    })

    it('hides the Tổng hợp tab but allows editing on their own retreat', async () => {
      retreatFixture = giaoDoanRetreat
      renderShell('r2')
      await screen.findByRole('heading', { name: 'Sống chung tu học' })
      expect(screen.queryByRole('link', { name: m.retreat_form_tab_summary() })).toBeNull()
      expect(screen.getByRole('link', { name: m.retreat_form_detail_edit() })).toBeTruthy()
      expect(await screen.findByText(/Giáo đoàn I · /)).toBeTruthy()
    })
  })

  it('closes an open retreat from the header', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.click(await screen.findByRole('button', { name: m.admin_retreats_close() }))
    await vi.waitFor(() =>
      expect(closeRetreatMock).toHaveBeenCalledWith(
        { role: 'he_phai_secretary', orgUnitId: null },
        'r1',
      ),
    )
  })

  it('opens a draft retreat from the header', async () => {
    const user = userEvent.setup()
    retreatFixture = { ...hePhaiRetreat, status: 'draft' }
    renderShell()
    await user.click(await screen.findByRole('button', { name: m.admin_retreats_open() }))
    await vi.waitFor(() => expect(openRetreatMock).toHaveBeenCalled())
  })

  it('offers no open / close once the list is finalized', async () => {
    retreatFixture = { ...hePhaiRetreat, status: 'finalized' }
    renderShell()
    await screen.findByRole('heading', { name: 'Khóa tu Truyền thống 2027' })
    expect(screen.queryByRole('button', { name: m.admin_retreats_open() })).toBeNull()
    expect(screen.queryByRole('button', { name: m.admin_retreats_close() })).toBeNull()
  })

  describe('lifecycle bar', () => {
    it('marks the current step', async () => {
      renderShell()
      await screen.findByRole('heading', { name: 'Khóa tu Truyền thống 2027' })
      expect(stepElement('open').hasAttribute('data-progress')).toBe(true)
      expect(stepElement('closed').hasAttribute('data-progress')).toBe(false)
      expect(stepElement('draft').hasAttribute('data-completed')).toBe(true)
    })

    it('shows a finalized retreat whose dates include today as ongoing', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2027-01-10T05:00:00.000Z'))
      retreatFixture = { ...hePhaiRetreat, status: 'finalized' }
      renderShell()
      await vi.waitFor(() =>
        expect(screen.getByText(m.retreat_form_status_ongoing())).toBeTruthy(),
      )
      expect(stepElement('ongoing').hasAttribute('data-progress')).toBe(true)
    })
  })
})
