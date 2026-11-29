import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { m } from '#/paraglide/messages'
import { retreatRepo } from '#/repositories/retreatRepo'
import { createRetreat } from '#/use-cases/createRetreat'
import { deleteRetreat } from '#/use-cases/deleteRetreat'
import { openRetreat } from '#/use-cases/openRetreat'
import { updateRetreat } from '#/use-cases/updateRetreat'
import { theme } from '../../theme'
import { RetreatFormPage } from './RetreatFormPage'
import type { AdminClaimState } from '#/auth/useAdminClaim'
import {
  DEFAULT_RETREAT_CERTIFICATE,
  DEFAULT_RETREAT_DOI_TUONG,
  type Retreat,
} from '#/domain/retreat'
import type { RetreatSession } from '#/domain/retreatSession'

const baseRetreat: Retreat = {
  id: 'r1',
  type: 'giao_doan',
  orgUnitId: 'gd-i',
  name: 'Khóa tu mùa hè',
  diaDiem: 'Chùa A',
  noiDung: 'Nội dung khóa tu',
  loai: 'khac',
  code: 'abc123',
  doiTuong: { ...DEFAULT_RETREAT_DOI_TUONG, ghiChu: 'Tăng ni' },
  participatingOrgUnitIds: 'all',
  certificate: { ...DEFAULT_RETREAT_CERTIFICATE },
  finalizedAt: null,
  finishedAt: null,
  thoiGianBatDau: '2026-07-31T17:00:00.000Z', // 2026-08-01 00:00 +07
  thoiGianKetThuc: '2026-08-10T16:59:59.000Z', // 2026-08-10 23:59:59 +07
  dangKyMoTu: '2026-06-30T17:00:00.000Z', // 2026-07-01 00:00 +07
  dangKyDongLuc: '2026-07-31T16:59:59.000Z', // 2026-07-31 23:59:59 +07
  extraFields: [{ key: 'phong', label: 'Phòng', kind: 'short_text', required: false }],
  quyenDangKy: 'both',
  status: 'draft',
  createdBy: 'admin-uid',
  createdAt: '2026-07-19T10:00:00.000Z',
  updatedAt: '2026-07-19T10:00:00.000Z',
}

const savedSession: RetreatSession = {
  id: 's1',
  retreatId: 'r1',
  date: '2026-08-01',
  buoi: 'sang',
  startTime: '07:00',
  endTime: '11:00',
  noiDung: 'Khai mạc',
}

const navigateMock = vi.fn()

const useAdminClaimMock = vi.fn<() => AdminClaimState>(() => ({
  status: 'admin' as const,
  uid: 'admin-uid',
  role: 'giao_doan_admin' as const,
  orgUnitId: 'gd-i',
}))

vi.mock('#/auth/useAdminClaim', () => ({
  useAdminClaim: () => useAdminClaimMock(),
}))

vi.mock('@tanstack/react-router', () => {
  const Link = ({
    children,
    to,
    params,
    // Router-only props must not reach the DOM.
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
    useNavigate: () => navigateMock,
  }
})

let retreatFixture: Retreat = baseRetreat
let sessionsFixture: RetreatSession[] = []
let staffFixture: Array<{ email: string; addedBy: string; addedAt: string }> = []

vi.mock('#/query/adminQueries', () => ({
  retreatQuery: (id: string) => ({
    queryKey: ['admin', 'retreat', id],
    queryFn: async () => retreatFixture,
    staleTime: 0,
  }),
  retreatSessionsQuery: (id: string) => ({
    queryKey: ['admin', 'retreatSessions', id],
    queryFn: async () => sessionsFixture,
    staleTime: 0,
  }),
  retreatStaffQuery: (id: string) => ({
    queryKey: ['admin', 'retreatStaff', id],
    queryFn: async () => staffFixture,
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

vi.mock('#/repositories/retreatRepo', () => ({
  retreatRepo: {
    saveSessions: vi.fn(),
    addStaff: vi.fn(),
    removeStaff: vi.fn(),
  },
}))
vi.mock('#/use-cases/createRetreat', () => ({ createRetreat: vi.fn() }))
vi.mock('#/use-cases/updateRetreat', () => ({ updateRetreat: vi.fn() }))
vi.mock('#/use-cases/openRetreat', () => ({ openRetreat: vi.fn() }))
vi.mock('#/use-cases/closeRetreat', () => ({ closeRetreat: vi.fn() }))
vi.mock('#/use-cases/deleteRetreat', () => ({ deleteRetreat: vi.fn() }))

const createRetreatMock = vi.mocked(createRetreat)
const updateRetreatMock = vi.mocked(updateRetreat)
const openRetreatMock = vi.mocked(openRetreat)
const deleteRetreatMock = vi.mocked(deleteRetreat)
const saveSessionsMock = vi.mocked(retreatRepo.saveSessions)
const addStaffMock = vi.mocked(retreatRepo.addStaff)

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
  Element.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  cleanup()
})

beforeEach(() => {
  useAdminClaimMock.mockReturnValue({
    status: 'admin',
    uid: 'admin-uid',
    role: 'giao_doan_admin',
    orgUnitId: 'gd-i',
  })
  retreatFixture = { ...baseRetreat }
  sessionsFixture = []
  staffFixture = []
  createRetreatMock.mockReset()
  updateRetreatMock.mockReset()
  openRetreatMock.mockReset()
  deleteRetreatMock.mockReset()
  saveSessionsMock.mockReset()
  addStaffMock.mockReset()
  navigateMock.mockReset()
  updateRetreatMock.mockResolvedValue(baseRetreat)
  createRetreatMock.mockResolvedValue({ ...baseRetreat, id: 'created-r' })
  openRetreatMock.mockResolvedValue({ ...baseRetreat, status: 'open' })
  deleteRetreatMock.mockResolvedValue(undefined)
  saveSessionsMock.mockResolvedValue([])
})

function renderForm({ mode }: { mode: 'create' | 'edit' }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme} defaultColorScheme="light">
        <RetreatFormPage
          mode={mode}
          retreatId={mode === 'edit' ? 'r1' : undefined}
        />
      </MantineProvider>
    </QueryClientProvider>,
  )
}

const saveButton = () => screen.getByRole('button', { name: m.admin_retreats_save() })

describe('RetreatFormPage', () => {
  it('renders the seven sections and key fields on edit', async () => {
    renderForm({ mode: 'edit' })
    expect(
      await screen.findByRole('heading', { name: m.retreat_form_title_edit() }),
    ).toBeTruthy()
    for (const title of [
      m.retreat_form_section_general(),
      m.retreat_form_section_doi_tuong(),
      m.retreat_form_section_registration(),
      m.retreat_form_section_extra_fields(),
      m.retreat_form_section_sessions(),
      m.retreat_form_section_staff(),
      m.retreat_form_section_certificate(),
    ]) {
      expect(screen.getByRole('heading', { name: title })).toBeTruthy()
    }
    expect(screen.getByDisplayValue('Khóa tu mùa hè')).toBeTruthy()
    expect(screen.getByDisplayValue('Chùa A')).toBeTruthy()
    expect(screen.getByDisplayValue('Phòng')).toBeTruthy()
    expect(screen.getByDisplayValue('2026-08-01')).toBeTruthy()
    expect(screen.getByDisplayValue('2026-08-10')).toBeTruthy()
  })

  it('shows open and delete for draft retreat', async () => {
    renderForm({ mode: 'edit' })
    expect(
      await screen.findByRole('button', { name: m.admin_retreats_open() }),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: m.admin_retreats_delete() }),
    ).toBeTruthy()
  })

  it('saves via updateRetreat with GMT+7 normalized dates and skips untouched sessions', async () => {
    const user = userEvent.setup()
    renderForm({ mode: 'edit' })
    await screen.findByDisplayValue('Khóa tu mùa hè')
    await user.click(saveButton())
    await vi.waitFor(() => expect(updateRetreatMock).toHaveBeenCalled())
    expect(updateRetreatMock).toHaveBeenCalledWith(
      { role: 'giao_doan_admin', orgUnitId: 'gd-i' },
      expect.objectContaining({
        retreatId: 'r1',
        fields: expect.objectContaining({
          thoiGianBatDau: '2026-07-31T17:00:00.000Z',
          thoiGianKetThuc: '2026-08-10T16:59:59.000Z',
          dangKyMoTu: '2026-06-30T17:00:00.000Z',
          dangKyDongLuc: '2026-07-31T16:59:59.000Z',
        }),
      }),
    )
    expect(saveSessionsMock).not.toHaveBeenCalled()
  })

  describe('field errors (AC2)', () => {
    it('shows required errors under each empty field and does not create', async () => {
      const user = userEvent.setup()
      renderForm({ mode: 'create' })
      await user.click(await screen.findByRole('button', { name: m.admin_retreats_save() }))
      // name, địa điểm, 2 course dates, 2 registration dates
      expect(await screen.findAllByText(m.retreat_form_error_required())).toHaveLength(6)
      expect(createRetreatMock).not.toHaveBeenCalled()
    })

    it('shows the date order error on the end date', async () => {
      const user = userEvent.setup()
      renderForm({ mode: 'edit' })
      const end = await screen.findByLabelText(
        new RegExp(m.admin_retreats_form_thoi_gian_ket_thuc()),
      )
      fireEvent.change(end, { target: { value: '2026-07-01' } })
      await user.click(saveButton())
      expect(await screen.findByText(m.retreat_form_error_date_order_course())).toBeTruthy()
      expect(updateRetreatMock).not.toHaveBeenCalled()
    })

    it('asks for a session when the certificate is enabled without any (AC5)', async () => {
      const user = userEvent.setup()
      retreatFixture = {
        ...baseRetreat,
        certificate: { ...DEFAULT_RETREAT_CERTIFICATE, enabled: true },
      }
      renderForm({ mode: 'edit' })
      await screen.findByDisplayValue('Khóa tu mùa hè')
      await user.click(saveButton())
      expect(
        await screen.findByText(m.retreat_form_error_certificate_needs_sessions()),
      ).toBeTruthy()
      expect(updateRetreatMock).not.toHaveBeenCalled()
    })

    it('blocks saving when a session lies outside the retreat dates', async () => {
      const user = userEvent.setup()
      sessionsFixture = [{ ...savedSession, date: '2026-09-01' }]
      renderForm({ mode: 'edit' })
      expect(
        await screen.findByText(m.retreat_form_error_session_outside_retreat()),
      ).toBeTruthy()
      await user.click(saveButton())
      expect(updateRetreatMock).not.toHaveBeenCalled()
    })
  })

  describe('sessions', () => {
    it('quick button creates sáng/chiều/tối for every day (AC4)', async () => {
      const user = userEvent.setup()
      renderForm({ mode: 'edit' })
      await screen.findByDisplayValue('Khóa tu mùa hè')
      await user.click(
        screen.getByRole('button', { name: m.retreat_form_sessions_quick() }),
      )
      // 2026-08-01 … 2026-08-10 = 10 days × 3 buổi
      expect(await screen.findAllByTestId('retreat-session-row')).toHaveLength(30)

      await user.click(saveButton())
      await vi.waitFor(() => expect(saveSessionsMock).toHaveBeenCalled())
      const saved = saveSessionsMock.mock.calls[0]![0]
      expect(saved.retreatId).toBe('r1')
      expect(saved.sessions).toHaveLength(30)
      expect(saved.sessions[0]).toMatchObject({
        date: '2026-08-01',
        buoi: 'sang',
        startTime: '07:00',
        endTime: '11:00',
      })
    })

    it('keeps existing sessions when the quick button runs again', async () => {
      const user = userEvent.setup()
      sessionsFixture = [savedSession]
      renderForm({ mode: 'edit' })
      await screen.findByDisplayValue('Khai mạc')
      await user.click(
        screen.getByRole('button', { name: m.retreat_form_sessions_quick() }),
      )
      expect(await screen.findAllByTestId('retreat-session-row')).toHaveLength(30)
      expect(screen.getByDisplayValue('Khai mạc')).toBeTruthy()
    })

    it('disables the quick button until both retreat dates are set', async () => {
      renderForm({ mode: 'create' })
      const quick = await screen.findByRole('button', {
        name: m.retreat_form_sessions_quick(),
      })
      expect((quick as HTMLButtonElement).disabled).toBe(true)
    })
  })

  describe('extra fields', () => {
    it('adds a question with a generated key and no manual key input (AC3)', async () => {
      const user = userEvent.setup()
      renderForm({ mode: 'edit' })
      await screen.findByDisplayValue('Phòng')
      expect(screen.queryByLabelText(m.admin_retreats_form_extra_field_key())).toBeNull()

      await user.click(
        screen.getByRole('button', { name: m.admin_retreats_form_extra_fields_add() }),
      )
      const rows = await screen.findAllByTestId('retreat-extra-field')
      expect(rows).toHaveLength(2)
      await user.type(
        within(rows[1]!).getByLabelText(m.admin_retreats_form_extra_field_label()),
        'Ngày đến',
      )
      await user.click(saveButton())
      await vi.waitFor(() => expect(updateRetreatMock).toHaveBeenCalled())
      expect(updateRetreatMock.mock.calls[0]![1].fields.extraFields).toEqual([
        { key: 'phong', label: 'Phòng', kind: 'short_text', required: false },
        { key: 'f2', label: 'Ngày đến', kind: 'short_text', required: false },
      ])
    })

    it('rejects an added question without a label', async () => {
      const user = userEvent.setup()
      renderForm({ mode: 'edit' })
      await screen.findByDisplayValue('Phòng')
      await user.click(
        screen.getByRole('button', { name: m.admin_retreats_form_extra_fields_add() }),
      )
      await user.click(saveButton())
      expect(await screen.findByText(m.retreat_form_error_required())).toBeTruthy()
      expect(updateRetreatMock).not.toHaveBeenCalled()
    })
  })

  describe('staff', () => {
    it('keeps staff locally on create and adds them after the retreat is created', async () => {
      const user = userEvent.setup()
      addStaffMock.mockResolvedValue({ email: 'a@x.vn', addedBy: 'u', addedAt: 'now' })
      renderForm({ mode: 'create' })
      const email = await screen.findByRole('textbox', { name: m.retreat_form_staff_email() })
      await user.type(email, 'Kiem.Soat@Example.vn')
      await user.click(screen.getByRole('button', { name: m.retreat_form_staff_add() }))
      expect(screen.getByText('kiem.soat@example.vn')).toBeTruthy()
      expect(addStaffMock).not.toHaveBeenCalled()

      await user.type(screen.getByLabelText(new RegExp(`^${m.admin_retreats_form_name()}`)), 'Khóa tu A')
      await user.type(screen.getByLabelText(new RegExp(`^${m.admin_retreats_form_dia_diem()}`)), 'Chùa B')
      fireEvent.change(screen.getByLabelText(new RegExp(m.admin_retreats_form_thoi_gian_bat_dau())), {
        target: { value: '2026-08-01' },
      })
      fireEvent.change(screen.getByLabelText(new RegExp(m.admin_retreats_form_thoi_gian_ket_thuc())), {
        target: { value: '2026-08-02' },
      })
      fireEvent.change(screen.getByLabelText(new RegExp(m.admin_retreats_form_dang_ky_mo_tu())), {
        target: { value: '2026-07-01' },
      })
      fireEvent.change(screen.getByLabelText(new RegExp(m.admin_retreats_form_dang_ky_dong_luc())), {
        target: { value: '2026-07-20' },
      })
      await user.click(saveButton())

      await vi.waitFor(() => expect(createRetreatMock).toHaveBeenCalled())
      expect(createRetreatMock).toHaveBeenCalledWith(
        { role: 'giao_doan_admin', orgUnitId: 'gd-i' },
        expect.objectContaining({ type: 'giao_doan', orgUnitId: 'gd-i', createdBy: 'admin-uid' }),
      )
      await vi.waitFor(() =>
        expect(addStaffMock).toHaveBeenCalledWith('created-r', 'kiem.soat@example.vn'),
      )
      await vi.waitFor(() =>
        expect(navigateMock).toHaveBeenCalledWith({
          to: '/admin/retreats/$id/registrations',
          params: { id: 'created-r' },
        }),
      )
    })

    it('adds and removes staff immediately on edit', async () => {
      const user = userEvent.setup()
      staffFixture = [{ email: 'old@x.vn', addedBy: 'u', addedAt: 'now' }]
      vi.mocked(retreatRepo.removeStaff).mockResolvedValue({ ok: true })
      addStaffMock.mockResolvedValue({ email: 'new@x.vn', addedBy: 'u', addedAt: 'now' })
      renderForm({ mode: 'edit' })
      expect(await screen.findByText('old@x.vn')).toBeTruthy()

      await user.type(
        screen.getByRole('textbox', { name: m.retreat_form_staff_email() }),
        'new@x.vn',
      )
      await user.click(screen.getByRole('button', { name: m.retreat_form_staff_add() }))
      await vi.waitFor(() => expect(addStaffMock).toHaveBeenCalledWith('r1', 'new@x.vn'))

      await user.click(
        screen.getByRole('button', { name: `${m.retreat_form_remove()} old@x.vn` }),
      )
      await vi.waitFor(() =>
        expect(retreatRepo.removeStaff).toHaveBeenCalledWith('r1', 'old@x.vn'),
      )
    })

    it('rejects an invalid email', async () => {
      const user = userEvent.setup()
      renderForm({ mode: 'create' })
      await user.type(
        await screen.findByRole('textbox', { name: m.retreat_form_staff_email() }),
        'khong-hop-le',
      )
      await user.click(screen.getByRole('button', { name: m.retreat_form_staff_add() }))
      expect(await screen.findByText(m.retreat_form_error_staff_email_invalid())).toBeTruthy()
    })
  })

  describe('certificate', () => {
    it('shows signer fields and the signature / seal image slots', async () => {
      retreatFixture = {
        ...baseRetreat,
        certificate: { ...DEFAULT_RETREAT_CERTIFICATE, enabled: true, signerName: 'TM. Ban Thư ký' },
      }
      renderForm({ mode: 'edit' })
      expect(await screen.findByDisplayValue('TM. Ban Thư ký')).toBeTruthy()
      expect(screen.getByDisplayValue('80')).toBeTruthy()
      expect(screen.getByLabelText(m.retreat_form_certificate_signature_image())).toBeEnabled()
      expect(screen.getByLabelText(m.retreat_form_certificate_seal_image())).toBeEnabled()
    })
  })

  describe('editable by status (R5)', () => {
    it('locks core fields after finalize but keeps địa điểm, nội dung, staff and certificate', async () => {
      retreatFixture = { ...baseRetreat, status: 'finalized' }
      renderForm({ mode: 'edit' })
      expect(await screen.findByText(m.retreat_form_locked_finalized())).toBeTruthy()
      expect(screen.getByDisplayValue('Khóa tu mùa hè')).toBeDisabled()
      expect(screen.getByDisplayValue('Phòng')).toBeDisabled()
      expect(screen.getByDisplayValue('Chùa A')).toBeEnabled()
      expect(screen.getByDisplayValue('Nội dung khóa tu')).toBeEnabled()
      expect(
        screen.getByRole('button', { name: m.admin_retreats_form_extra_fields_add() }),
      ).toBeDisabled()
      expect(
        await screen.findByRole('textbox', { name: m.retreat_form_staff_email() }),
      ).toBeEnabled()
      expect(screen.getByRole('button', { name: m.admin_retreats_save() })).toBeEnabled()
      expect(screen.queryByRole('button', { name: m.admin_retreats_open() })).toBeNull()
      expect(screen.queryByRole('button', { name: m.admin_retreats_delete() })).toBeNull()
    })

    it('disables past sessions after finalize', async () => {
      retreatFixture = { ...baseRetreat, status: 'finalized' }
      sessionsFixture = [savedSession]
      renderForm({ mode: 'edit' })
      expect(await screen.findByDisplayValue('Khai mạc')).toBeDisabled()
    })

    it('is view only once finished', async () => {
      retreatFixture = { ...baseRetreat, status: 'finished' }
      renderForm({ mode: 'edit' })
      expect(await screen.findByText(m.retreat_form_locked_finished())).toBeTruthy()
      expect(screen.getByDisplayValue('Chùa A')).toBeDisabled()
      expect(screen.queryByRole('button', { name: m.admin_retreats_save() })).toBeNull()
    })
  })

  describe('scope', () => {
    it('fixes a giáo đoàn secretary to giáo đoàn level and their own org unit', async () => {
      renderForm({ mode: 'create' })
      await screen.findByRole('button', { name: m.admin_retreats_save() })
      expect(screen.queryByRole('combobox', { name: m.retreat_form_type_label() })).toBeNull()
      const orgUnit = screen.getByRole('combobox', {
        name: new RegExp(`^${m.admin_retreats_form_org_unit()}`),
      })
      expect(orgUnit).toBeDisabled()
      expect(await screen.findByDisplayValue('Giáo đoàn I')).toBe(orgUnit)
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

      it('offers the level chooser and only asks for an org unit for giáo đoàn retreats', async () => {
        const user = userEvent.setup()
        renderForm({ mode: 'create' })
        const level = await screen.findByRole('combobox', {
          name: new RegExp(`^${m.retreat_form_type_label()}`),
        })
        expect(level).toHaveValue(m.retreat_form_type_he_phai())
        expect(
          screen.queryByRole('combobox', {
            name: new RegExp(`^${m.admin_retreats_form_org_unit()}`),
          }),
        ).toBeNull()
        expect(screen.getByText(m.retreat_form_participating_label())).toBeTruthy()

        await user.click(level)
        await user.click(
          await screen.findByRole('option', {
            name: m.retreat_form_type_giao_doan(),
            hidden: true,
          }),
        )
        expect(
          await screen.findByRole('combobox', {
            name: new RegExp(`^${m.admin_retreats_form_org_unit()}`),
          }),
        ).toBeEnabled()
        expect(screen.queryByText(m.retreat_form_participating_label())).toBeNull()
      })

      it('requires an org unit for a giáo đoàn retreat', async () => {
        const user = userEvent.setup()
        renderForm({ mode: 'create' })
        const level = await screen.findByRole('combobox', {
          name: new RegExp(`^${m.retreat_form_type_label()}`),
        })
        await user.click(level)
        await user.click(
          await screen.findByRole('option', {
            name: m.retreat_form_type_giao_doan(),
            hidden: true,
          }),
        )
        await user.click(saveButton())
        expect(await screen.findAllByText(m.retreat_form_error_required())).toHaveLength(7)
      })
    })
  })
})
