import { MantineProvider } from '@mantine/core'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { m } from '#/paraglide/messages'
import { theme } from '../../theme'
import { AdminShell } from './AdminShell'

const signOutMock = vi.fn()
const useAdminClaimMock = vi.fn()

vi.mock('#/auth/useAuth', () => ({
  useAuth: () => ({
    signOut: signOutMock,
    user: { getIdToken: vi.fn(async () => 'admin-id-token') },
  }),
}))

vi.mock('#/auth/useAdminClaim', () => ({
  useAdminClaim: () => useAdminClaimMock(),
}))

vi.mock('./AdminDirectorySearch', () => ({
  AdminDirectorySearch: () => (
    <button type="button" aria-label="Tìm kiếm">
      Search
    </button>
  ),
}))

vi.mock('#/use-cases/ensurePublicInvite', () => ({
  ensurePublicInvite: vi.fn(async () => ({
    id: 'public',
    token: 'public',
    createdBy: 'admin-uid',
    createdAt: '2026-07-19T00:00:00.000Z',
  })),
}))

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

function renderShell(initialPath = '/admin/temples') {
  const rootRoute = createRootRoute({
    component: () => (
      <MantineProvider theme={theme} defaultColorScheme="light">
        <AdminShell>
          <div>child</div>
        </AdminShell>
      </MantineProvider>
    ),
  })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  })
  return render(<RouterProvider router={router} />)
}

describe('AdminShell', () => {
  beforeEach(() => {
    useAdminClaimMock.mockReturnValue({
      status: 'admin',
      uid: 'admin-uid',
      role: 'he_phai_admin',
      orgUnitId: null,
    })
  })

  it('hides directory nav for kiem_soat', async () => {
    useAdminClaimMock.mockReturnValue({
      status: 'admin',
      uid: 'ks-uid',
      role: 'kiem_soat',
      orgUnitId: null,
    })
    renderShell()
    const nav = await screen.findByRole('navigation')
    expect(within(nav).queryByText(m.admin_nav_temples())).toBeNull()
    expect(within(nav).queryByText(m.admin_nav_tang())).toBeNull()
    expect(within(nav).queryByText(m.admin_nav_ni())).toBeNull()
    expect(within(nav).queryByText(m.admin_nav_org_units())).toBeNull()
    expect(within(nav).queryByText(m.admin_nav_member_stats())).toBeNull()
    expect(within(nav).queryByText(m.admin_nav_temple_stats())).toBeNull()
  })

  it('shows only the Điểm danh nav for kiem_soat', async () => {
    useAdminClaimMock.mockReturnValue({
      status: 'admin',
      uid: 'ks-uid',
      role: 'kiem_soat',
      orgUnitId: null,
    })
    renderShell('/admin/diem-danh')
    const nav = await screen.findByRole('navigation')
    const links = within(nav).getAllByRole('link')
    expect(links.map((el) => el.textContent?.trim())).toEqual([m.admin_nav_diem_danh()])
    expect(links[0].getAttribute('href')).toBe('/admin/diem-danh')
    expect(within(nav).queryByText(m.admin_nav_retreats())).toBeNull()
  })

  it('keeps Điểm danh out of the main nav for retreat organizers', async () => {
    renderShell()
    const nav = await screen.findByRole('navigation')
    expect(within(nav).queryByText(m.admin_nav_diem_danh())).toBeNull()
  })

  it('shows directory nav for giao_doan_admin', async () => {
    useAdminClaimMock.mockReturnValue({
      status: 'admin',
      uid: 'gd-uid',
      role: 'giao_doan_admin',
      orgUnitId: 'gd-i',
    })
    renderShell()
    const nav = await screen.findByRole('navigation')
    expect(within(nav).getByText(m.admin_nav_temples())).toBeTruthy()
    expect(within(nav).getByText(m.admin_nav_tang())).toBeTruthy()
    expect(within(nav).getByText(m.admin_nav_ni())).toBeTruthy()
    expect(within(nav).getByText(m.admin_nav_org_units())).toBeTruthy()
  })

  it('shows member and temple stats nav adjacent for directory managers', async () => {
    renderShell()
    const nav = await screen.findByRole('navigation')
    const memberStats = within(nav).getByText(m.admin_nav_member_stats())
    const templeStats = within(nav).getByText(m.admin_nav_temple_stats())
    expect(memberStats).toBeTruthy()
    expect(templeStats).toBeTruthy()
    expect(m.admin_nav_temple_stats()).toBe('Thống kê tịnh xá')

    const links = within(nav)
      .getAllByRole('link')
      .map((el) => el.textContent?.trim())
    const memberIdx = links.indexOf(m.admin_nav_member_stats())
    const templeIdx = links.indexOf(m.admin_nav_temple_stats())
    expect(memberIdx).toBeGreaterThanOrEqual(0)
    expect(templeIdx).toBe(memberIdx + 1)
  })

  it('does not mark temples list as router-active on temple stats path', async () => {
    renderShell('/admin/temples/stats')
    const nav = await screen.findByRole('navigation')
    const templesLink = within(nav).getByRole('link', {
      name: m.admin_nav_temples(),
    })
    const templeStatsLink = within(nav).getByRole('link', {
      name: m.admin_nav_temple_stats(),
    })
    expect(templesLink.getAttribute('data-status')).not.toBe('active')
    expect(templeStatsLink.getAttribute('data-status')).toBe('active')
  })

  it('keeps temples list mantine-active on nested temple edit path', async () => {
    renderShell('/admin/temples/abc')
    const nav = await screen.findByRole('navigation')
    const templesLink = within(nav).getByRole('link', {
      name: m.admin_nav_temples(),
    })
    expect(templesLink.getAttribute('data-active')).toBe('true')
    expect(templesLink.getAttribute('data-status')).not.toBe('active')
  })

  it('renders nav link text from Paraglide', async () => {
    renderShell()
    const nav = await screen.findByRole('navigation')
    expect(within(nav).getByText(m.admin_nav_temples())).toBeTruthy()
    expect(within(nav).getByText(m.admin_nav_tang())).toBeTruthy()
    expect(within(nav).getByText(m.admin_nav_ni())).toBeTruthy()
    expect(within(nav).getByText(m.admin_nav_org_units())).toBeTruthy()
  })

  it('renders breadcrumbs for the current path', async () => {
    renderShell('/admin/temples')
    const header = await screen.findByRole('banner')
    expect(header.parentElement?.getAttribute('data-layout')).toBe('alt')
    expect(within(header).getByText(m.admin_title())).toBeTruthy()
    expect(within(header).getByText(m.admin_nav_temples())).toBeTruthy()
  })

  it('renders copy form link next to notifications', async () => {
    renderShell('/admin/temples')
    const header = await screen.findByRole('banner')
    expect(
      within(header).getByRole('button', { name: m.admin_copy_form_link() }),
    ).toBeTruthy()
    expect(
      within(header).getByRole('button', { name: m.admin_notifications_aria() }),
    ).toBeTruthy()
    expect(
      within(header).getByRole('button', { name: m.admin_search_open_aria() }),
    ).toBeTruthy()
  })

  it('hides directory search for kiem_soat', async () => {
    useAdminClaimMock.mockReturnValue({
      status: 'admin',
      uid: 'ks-uid',
      role: 'kiem_soat',
      orgUnitId: null,
    })
    renderShell()
    const header = await screen.findByRole('banner')
    expect(
      within(header).queryByRole('button', { name: m.admin_search_open_aria() }),
    ).toBeNull()
  })

  it('opens empty notifications popover', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.click(
      await screen.findByRole('button', { name: m.admin_notifications_aria() }),
    )
    expect(await screen.findByText(m.admin_notifications_empty())).toBeTruthy()
  })

  it('shows burger that toggles mobile navbar', async () => {
    const user = userEvent.setup()
    renderShell()
    const burger = await screen.findByRole('button', {
      name: m.admin_nav_menu_aria(),
    })
    expect(burger).toBeTruthy()
    expect(burger.getAttribute('aria-expanded')).toBe('false')
    await user.click(burger)
    expect(burger.getAttribute('aria-expanded')).toBe('true')
    const nav = screen.getByRole('navigation')
    expect(nav).toBeTruthy()
  })

  it('closes mobile navbar when a nav link is clicked', async () => {
    const user = userEvent.setup()
    renderShell()
    const burger = await screen.findByRole('button', {
      name: m.admin_nav_menu_aria(),
    })
    await user.click(burger)
    expect(burger.getAttribute('aria-expanded')).toBe('true')
    const nav = screen.getByRole('navigation')
    await user.click(within(nav).getByText(m.admin_nav_temples()))
    expect(burger.getAttribute('aria-expanded')).toBe('false')
  })
})
