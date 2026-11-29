import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { m } from '#/paraglide/messages'
import { theme } from '../../theme'
import { RetreatRegistrationConfirm } from './RetreatRegistrationConfirm'
import { DEFAULT_RETREAT_CERTIFICATE, DEFAULT_RETREAT_DOI_TUONG } from '#/domain/retreat'
import type { Member } from '#/domain/types'

const address = { cityCode: '01', cityName: 'Hà Nội', wardCode: '001', wardName: 'Ba Đình', line: '1 Phố A' }
const parent = { hoTen: 'Cha A', namSinh: '1960', ngheNghiep: 'Nông', noiO: 'Hà Nội' }

// Has every field memberProfileReadyForRegistration requires.
const member: Member = {
  id: 'm1',
  orgUnitId: 'gd-i',
  orgUnitName: 'Giáo đoàn I',
  sanghaType: 'tang',
  status: 'draft',
  theDanh: 'Thế A',
  phapDanh: 'Pháp A',
  ngaySinh: '1990-01-01',
  noiSinh: address,
  cccd: '001234567890',
  dienThoai: '0901234567',
  email: 'a@example.com',
  diaChiThuongTru: address,
  ngayXuatGia: '2010-01-01',
  noiXuatGia: address,
  hienTuHoc: 'Chùa A',
  bonSu: 'Thầy B',
  haLap: 15,
  giaoPhamHePhai: { rank: 'Đại đức' },
  giaoPhamGiaoHoi: { rank: 'Đại đức' },
  documents: { cccd: { frontPath: 'f.jpg', backPath: 'b.jpg' } },
  giaDinh: { cha: parent, me: { ...parent, hoTen: 'Mẹ A' } },
  inviteId: 'retreat_r1',
  currentTempleId: null,
  photoPath: 'p.jpg',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  lockedAt: null,
  lockedBy: null,
  editRequestedAt: null,
  editRequestedBy: null,
}

const retreat = {
  id: 'r1',
  type: 'giao_doan' as const,
  orgUnitId: 'gd-i',
  name: 'Khóa tu mùa hè',
  diaDiem: 'Chùa A',
  noiDung: 'Nội dung',
  loai: 'khac' as const,
  code: 'abc123',
  doiTuong: { ...DEFAULT_RETREAT_DOI_TUONG, ghiChu: 'Tăng ni' },
  participatingOrgUnitIds: 'all' as const,
  certificate: { ...DEFAULT_RETREAT_CERTIFICATE },
  finalizedAt: null,
  finishedAt: null,
  thoiGianBatDau: '2026-08-01T08:00:00.000Z',
  thoiGianKetThuc: '2026-08-10T18:00:00.000Z',
  dangKyMoTu: '2026-07-01T00:00:00.000Z',
  dangKyDongLuc: '2026-07-31T23:59:00.000Z',
  extraFields: [{ key: 'note', label: 'Ghi chú', kind: 'short_text' as const, required: true }],
  quyenDangKy: 'both' as const,
  status: 'open' as const,
  createdBy: 'admin-uid',
  createdAt: '2026-07-19T10:00:00.000Z',
  updatedAt: '2026-07-19T10:00:00.000Z',
}

const getRegistrationMock = vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => null)

const registerMock = vi.fn(async (..._args: unknown[]) => ({
  id: 'r1_m1',
  retreatId: 'r1',
  memberId: 'm1',
  orgUnitId: 'gd-i',
  registeredVia: 'self' as const,
  registeredBy: null,
  extraAnswers: { note: 'hello' },
  status: 'pending' as const,
  approvedBy: null,
  approvedAt: null,
  createdAt: '2026-07-20T00:00:00.000Z',
  updatedAt: '2026-07-20T00:00:00.000Z',
}))

vi.mock('#/repositories/retreatRegistrationRepo', () => ({
  retreatRegistrationRepo: {
    getById: (...args: unknown[]) => getRegistrationMock(...args),
  },
}))

vi.mock('#/use-cases/registerMyRetreat', () => ({
  registerMyRetreat: (...args: unknown[]) => registerMock(...args),
}))

vi.mock('#/use-cases/memberSessionStorage', () => ({
  getMemberSession: () => ({
    sessionToken: 'tok-1',
    expiresAt: '2099-01-01T00:00:00.000Z',
    memberId: 'm1',
  }),
  clearMemberSession: vi.fn(),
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

// Inside the fixture's registration window (dangKyMoTu..dangKyDongLuc).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-07-20T00:00:00.000Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

beforeEach(() => {
  registerMock.mockClear()
  getRegistrationMock.mockReset()
  getRegistrationMock.mockResolvedValue(null)
})

function renderConfirm(
  props: Partial<React.ComponentProps<typeof RetreatRegistrationConfirm>> = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MantineProvider theme={theme} defaultColorScheme="light">
        <RetreatRegistrationConfirm retreat={retreat} member={member} {...props} />
      </MantineProvider>
    </QueryClientProvider>,
  )
}

describe('RetreatRegistrationConfirm', () => {
  it('shows read-only member summary and extra fields', async () => {
    renderConfirm()
    expect(
      await screen.findByRole('heading', { name: m.retreat_portal_register_title() }),
    ).toBeTruthy()
    expect(screen.getByText('Pháp A')).toBeTruthy()
    expect(screen.getByText('Thế A')).toBeTruthy()
    expect(screen.getByText('Giáo đoàn I')).toBeTruthy()
    expect(
      screen.getByRole('link', { name: m.retreat_portal_update_profile() }),
    ).toHaveAttribute('href', '/f/public/edit/member/m1')
    expect(screen.getByRole('textbox', { name: /Ghi chú/ })).toBeTruthy()
    expect(
      screen.getByRole('button', { name: m.retreat_portal_submit() }),
    ).toBeTruthy()
  })

  it('registers with the member session and extra answers', async () => {
    const user = userEvent.setup()
    renderConfirm()

    await user.type(
      await screen.findByRole('textbox', { name: /Ghi chú/ }),
      'hello',
    )
    await user.click(screen.getByRole('button', { name: m.retreat_portal_submit() }))

    await waitFor(() => {
      expect(registerMock).toHaveBeenCalledWith({
        sessionToken: 'tok-1',
        retreatId: 'r1',
        extraAnswers: { note: 'hello' },
      })
    })

    expect(await screen.findByText(m.registration_success_title())).toBeTruthy()
  })

  it('shows approved status when registration already exists', async () => {
    getRegistrationMock.mockResolvedValue({
      id: 'r1_m1',
      retreatId: 'r1',
      memberId: 'm1',
      orgUnitId: 'gd-i',
      registeredVia: 'self',
      registeredBy: null,
      extraAnswers: { note: 'hello' },
      status: 'approved',
      rejectionReason: null,
      approvedBy: 'admin-1',
      approvedAt: '2026-07-21T00:00:00.000Z',
      createdAt: '2026-07-20T00:00:00.000Z',
      updatedAt: '2026-07-21T00:00:00.000Z',
    })

    renderConfirm()

    expect(
      await screen.findByRole('heading', {
        name: m.registration_status_approved_title(),
      }),
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: m.retreat_portal_submit() }),
    ).toBeNull()
  })

  it('shows error alert when registration lookup fails', async () => {
    getRegistrationMock.mockRejectedValue(new Error('network'))

    renderConfirm()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      m.registration_error_generic(),
    )
    expect(
      screen.queryByRole('button', { name: m.retreat_portal_submit() }),
    ).toBeNull()
    expect(
      screen.queryByRole('heading', { name: m.retreat_portal_register_title() }),
    ).toBeNull()
  })

  it('shows gate instead of form when no registration and retreat closed', async () => {
    const closedRetreat = { ...retreat, status: 'closed' as const }
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={client}>
        <MantineProvider theme={theme} defaultColorScheme="light">
          <RetreatRegistrationConfirm retreat={closedRetreat} member={member} />
        </MantineProvider>
      </QueryClientProvider>,
    )

    expect(await screen.findByText(m.registration_gate_closed())).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: m.retreat_portal_submit() }),
    ).toBeNull()
  })

  it('shows complete-profile instead of submit when the profile is not ready', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MantineProvider theme={theme} defaultColorScheme="light">
          <RetreatRegistrationConfirm retreat={retreat} member={{ ...member, email: '' }} />
        </MantineProvider>
      </QueryClientProvider>,
    )

    expect(
      await screen.findByRole('link', { name: m.retreat_portal_complete_profile() }),
    ).toHaveAttribute('href', '/f/public/edit/member/m1')
    expect(screen.queryByRole('button', { name: m.retreat_portal_submit() })).toBeNull()
  })

  it('lets a member register again after cancelling', async () => {
    getRegistrationMock.mockResolvedValue({
      id: 'r1_m1',
      retreatId: 'r1',
      memberId: 'm1',
      orgUnitId: 'gd-i',
      registeredVia: 'self',
      registeredBy: null,
      extraAnswers: {},
      status: 'cancelled',
      rejectionReason: null,
      approvedBy: null,
      approvedAt: null,
      createdAt: '2026-07-20T00:00:00.000Z',
      updatedAt: '2026-07-21T00:00:00.000Z',
    })

    renderConfirm()

    expect(await screen.findByRole('textbox', { name: /Ghi chú/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: m.retreat_portal_submit() })).toBeTruthy()
  })

  it('waits for required answers, then calls onRegistered instead of showing success', async () => {
    const user = userEvent.setup()
    const onRegistered = vi.fn()
    renderConfirm({ onRegistered })

    const submit = await screen.findByRole('button', { name: m.retreat_portal_submit() })
    expect(submit).toBeDisabled()

    await user.type(screen.getByRole('textbox', { name: /Ghi chú/ }), 'hello')
    await user.click(submit)

    await waitFor(() => expect(onRegistered).toHaveBeenCalled())
    expect(screen.queryByText(m.registration_success_title())).toBeNull()
  })
})
