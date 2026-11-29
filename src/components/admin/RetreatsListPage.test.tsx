import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { m } from '#/paraglide/messages'
import { theme } from '../../theme'
import { RetreatsListPage } from './RetreatsListPage'
import type { AdminClaimState } from '#/auth/useAdminClaim'
import { DEFAULT_RETREAT_CERTIFICATE, DEFAULT_RETREAT_DOI_TUONG } from '#/domain/retreat'
import type { RetreatAdminListItem } from '#/repositories/adminListTypes'

const draftRetreat: RetreatAdminListItem = {
  registrationCount: 0,
  id: 'r1',
  type: 'giao_doan',
  orgUnitId: 'gd-i',
  name: 'Khóa tu mùa hè',
  diaDiem: 'Chùa A',
  noiDung: 'Nội dung',
  loai: 'song_chung_tu_hoc',
  code: 'abc123',
  doiTuong: { ...DEFAULT_RETREAT_DOI_TUONG, ghiChu: 'Tăng ni' },
  participatingOrgUnitIds: 'all',
  certificate: { ...DEFAULT_RETREAT_CERTIFICATE },
  finalizedAt: null,
  finishedAt: null,
  thoiGianBatDau: '2026-08-01T08:00:00.000Z',
  thoiGianKetThuc: '2026-08-10T18:00:00.000Z',
  dangKyMoTu: '2026-07-01T00:00:00.000Z',
  dangKyDongLuc: '2026-07-31T23:59:00.000Z',
  extraFields: [],
  quyenDangKy: 'both',
  status: 'draft',
  createdBy: 'admin-uid',
  createdAt: '2026-07-19T10:00:00.000Z',
  updatedAt: '2026-07-19T10:00:00.000Z',
}

const openRetreat: RetreatAdminListItem = {
  ...draftRetreat,
  id: 'r2',
  name: 'Khóa tu thu',
  status: 'open',
  registrationCount: 12,
}

const hePhaiRetreat: RetreatAdminListItem = {
  ...draftRetreat,
  id: 'r3',
  type: 'he_phai',
  orgUnitId: null,
  name: 'Khóa tu Hệ phái',
  loai: 'truyen_thong',
  status: 'closed',
  registrationCount: 412,
  myOrgRegistrationCount: 58,
}

let retreatItems = [draftRetreat, openRetreat]

const deleteRetreatsMock = vi.fn()

const listQueryFor = (filters: unknown) => ({
  queryKey: ['admin', 'retreats', filters as object],
  queryFn: async () => ({ items: retreatItems, nextCursor: null }),
  staleTime: 0,
})

const retreatsQueryMock = vi.fn((filters?: unknown) => listQueryFor(filters))

const useAdminClaimMock = vi.fn<() => AdminClaimState>(() => ({
  status: 'admin' as const,
  uid: 'admin-uid',
  role: 'giao_doan_admin' as const,
  orgUnitId: 'gd-i',
}))

vi.mock('#/auth/useAdminClaim', () => ({
  useAdminClaim: () => useAdminClaimMock(),
}))

vi.mock('#/auth/useAuth', () => ({
  useAuth: () => ({
    user: { getIdToken: vi.fn(async () => 'admin-id-token') },
    loading: false,
    signOut: vi.fn(),
  }),
}))

vi.mock('@tanstack/react-router', () => {
  const Link = ({
    children,
    to,
    params,
    ...props
  }: {
    children: React.ReactNode
    to: string
    params?: { id: string }
  }) => {
    const href =
      params?.id && to.includes('$id') ? to.replace('$id', params.id) : to
    return (
      <a href={href} {...props}>
        {children}
      </a>
    )
  }
  return {
    Link,
    createLink: () => Link,
  }
})

vi.mock('#/query/adminQueries', () => ({
  retreatsQuery: (filters: unknown) => retreatsQueryMock(filters),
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

vi.mock('#/use-cases/deleteRetreats', () => ({
  deleteRetreats: (...args: unknown[]) => deleteRetreatsMock(...args),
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

beforeEach(() => {
  useAdminClaimMock.mockReturnValue({
    status: 'admin',
    uid: 'admin-uid',
    role: 'giao_doan_admin',
    orgUnitId: 'gd-i',
  })
  retreatItems = [draftRetreat, openRetreat]
  retreatsQueryMock.mockReset()
  retreatsQueryMock.mockImplementation(listQueryFor)
  deleteRetreatsMock.mockReset()
  deleteRetreatsMock.mockResolvedValue(undefined)
})

function renderList() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme} defaultColorScheme="light">
        <RetreatsListPage />
      </MantineProvider>
    </QueryClientProvider>,
  )
  return { ...view, queryClient }
}

describe('RetreatsListPage', () => {
  it('renders heading, create link, and retreat row', async () => {
    renderList()
    expect(
      await screen.findByRole('heading', { name: m.admin_nav_retreats() }),
    ).toBeTruthy()
    const createLink = screen.getByRole('link', { name: m.admin_retreats_create() })
    expect(createLink.getAttribute('href')).toBe('/admin/retreats/new')
    expect(await screen.findByText('Khóa tu mùa hè')).toBeTruthy()
    const detailLink = screen.getByRole('link', { name: 'Khóa tu mùa hè' })
    expect(detailLink.getAttribute('href')).toBe('/admin/retreats/r1/registrations')
  })

  it('shows schedule columns as GMT+7 dates without time', async () => {
    renderList()
    await screen.findByText('Khóa tu mùa hè')
    // 2026-08-01T08:00Z → 15:00 +07 → 01/08/2026; 2026-08-10T18:00Z → 01:00 +07 next day
    expect(screen.getAllByText('01/08/2026 – 11/08/2026').length).toBeGreaterThan(0)
    // 2026-07-01T00:00Z → 07:00 +07; 2026-07-31T23:59Z → 06:59 +07 on 01/08
    expect(screen.getAllByText('01/07/2026 – 01/08/2026').length).toBeGreaterThan(0)
    expect(screen.queryByText(/\d{1,2}:\d{2}/)).toBeNull()
  })

  it('scopes list query to giao doan org unit', async () => {
    renderList()
    await screen.findByText('Khóa tu mùa hè')
    expect(retreatsQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({ orgUnitId: 'gd-i' }),
    )
  })

  it('shows delete only for draft rows', async () => {
    renderList()
    await screen.findByText('Khóa tu mùa hè')
    expect(
      screen.getByRole('button', {
        name: `${m.admin_retreats_delete()} Khóa tu mùa hè`,
      }),
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', {
        name: `${m.admin_retreats_delete()} Khóa tu thu`,
      }),
    ).toBeNull()
  })

  it('deletes draft retreat after confirm', async () => {
    const user = userEvent.setup()
    const { queryClient } = renderList()
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
    await screen.findByText('Khóa tu mùa hè')
    await user.click(
      screen.getByRole('button', {
        name: `${m.admin_retreats_delete()} Khóa tu mùa hè`,
      }),
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Xóa' }))
    expect(deleteRetreatsMock).toHaveBeenCalledWith(
      { role: 'giao_doan_admin', orgUnitId: 'gd-i' },
      ['r1'],
    )
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['admin', 'retreats'],
    })
  })

  it('bulk deletes the selected draft retreats and offers no checkbox on other rows', async () => {
    retreatItems = [draftRetreat, { ...draftRetreat, id: 'r4', name: 'Khóa tu đông' }, openRetreat]
    const user = userEvent.setup()
    renderList()
    await screen.findByText('Khóa tu mùa hè')
    expect(screen.queryByRole('checkbox', { name: 'Khóa tu thu' })).toBeNull()
    await user.click(screen.getByRole('checkbox', { name: 'Khóa tu mùa hè' }))
    await user.click(screen.getByRole('checkbox', { name: 'Khóa tu đông' }))
    expect(screen.getByText(m.admin_bulk_selected({ count: 2 }))).toBeTruthy()
    await user.click(screen.getByRole('button', { name: m.admin_bulk_delete() }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Xóa' }))
    expect(deleteRetreatsMock).toHaveBeenCalledWith(
      { role: 'giao_doan_admin', orgUnitId: 'gd-i' },
      ['r1', 'r4'],
    )
  })

  it('shows level, loại and registration counts per row', async () => {
    retreatItems = [draftRetreat, hePhaiRetreat]
    renderList()
    await screen.findByText('Khóa tu Hệ phái')
    const hePhaiRow = screen.getByRole('row', { name: /Khóa tu Hệ phái/ })
    expect(within(hePhaiRow).getByText(m.retreat_form_type_he_phai())).toBeTruthy()
    expect(within(hePhaiRow).getByText(m.retreat_form_loai_truyen_thong())).toBeTruthy()
    expect(within(hePhaiRow).getByText('412')).toBeTruthy()
    expect(
      within(hePhaiRow).getByText(m.retreat_form_list_my_org_count({ count: 58 })),
    ).toBeTruthy()
    const ownRow = screen.getByRole('row', { name: /Khóa tu mùa hè/ })
    expect(within(ownRow).getByText(m.retreat_form_loai_song_chung_tu_hoc())).toBeTruthy()
    expect(within(ownRow).queryByText(/GĐ:/)).toBeNull()
  })

  it('shows type, loại and status filters but no org unit filter to a giáo đoàn secretary', async () => {
    renderList()
    await screen.findByText('Khóa tu mùa hè')
    for (const name of [
      m.retreat_form_type_label(),
      m.retreat_form_loai_label(),
      m.admin_retreats_filter_status(),
    ]) {
      expect(screen.getByRole('combobox', { name })).toBeTruthy()
    }
    expect(
      screen.queryByRole('combobox', { name: m.admin_retreats_filter_org_unit() }),
    ).toBeNull()
  })

  it('lists hệ phái retreats without an org unit when a giáo đoàn secretary filters by that level', async () => {
    const user = userEvent.setup()
    renderList()
    await screen.findByText('Khóa tu mùa hè')
    await user.click(screen.getByRole('combobox', { name: m.retreat_form_type_label() }))
    await user.click(
      await screen.findByRole('option', {
        name: m.retreat_form_type_he_phai(),
        hidden: true,
      }),
    )
    await vi.waitFor(() =>
      expect(retreatsQueryMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: 'he_phai', orgUnitId: undefined }),
      ),
    )
  })

  it('passes the loại filter to the list query', async () => {
    const user = userEvent.setup()
    renderList()
    await screen.findByText('Khóa tu mùa hè')
    await user.click(screen.getByRole('combobox', { name: m.retreat_form_loai_label() }))
    await user.click(
      await screen.findByRole('option', {
        name: m.retreat_form_loai_chuyen_de(),
        hidden: true,
      }),
    )
    await vi.waitFor(() =>
      expect(retreatsQueryMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ loai: 'chuyen_de', orgUnitId: 'gd-i' }),
      ),
    )
  })

  describe('he_phai_secretary', () => {
    beforeEach(() => {
      useAdminClaimMock.mockReturnValue({
        status: 'admin',
        uid: 'admin-uid',
        role: 'he_phai_secretary',
        orgUnitId: null,
      })
    })

    it('shows type and org unit filters', async () => {
      renderList()
      await screen.findByText('Khóa tu mùa hè')
      expect(
        screen.getByRole('combobox', { name: m.retreat_form_type_label() }),
      ).toBeTruthy()
      expect(
        screen.getByRole('combobox', { name: m.admin_retreats_filter_org_unit() }),
      ).toBeTruthy()
    })

    it('does not scope the query to an org unit by default', async () => {
      renderList()
      await screen.findByText('Khóa tu mùa hè')
      expect(retreatsQueryMock).toHaveBeenCalledWith(
        expect.objectContaining({ orgUnitId: undefined, type: undefined }),
      )
    })

    it('passes the type filter and disables the org unit filter for hệ phái retreats', async () => {
      const user = userEvent.setup()
      renderList()
      await screen.findByText('Khóa tu mùa hè')
      await user.click(screen.getByRole('combobox', { name: m.retreat_form_type_label() }))
      await user.click(
        await screen.findByRole('option', {
          name: m.retreat_form_type_he_phai(),
          hidden: true,
        }),
      )
      await vi.waitFor(() =>
        expect(retreatsQueryMock).toHaveBeenLastCalledWith(
          expect.objectContaining({ type: 'he_phai' }),
        ),
      )
      expect(
        screen.getByRole('combobox', { name: m.admin_retreats_filter_org_unit() }),
      ).toBeDisabled()
    })
  })
})
