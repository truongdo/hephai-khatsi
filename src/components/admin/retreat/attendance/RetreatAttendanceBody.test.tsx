import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthClaims } from '#/domain/authClaims'
import {
  DEFAULT_RETREAT_CERTIFICATE,
  DEFAULT_RETREAT_DOI_TUONG,
  type Retreat,
} from '#/domain/retreat'
import type {
  AttendanceMemberStat,
  AttendanceSessionSummary,
  AttendanceStats,
} from '#/domain/retreatAttendance'
import { m } from '#/paraglide/messages'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { theme } from '../../../../theme'
import { RetreatAttendanceBody } from './RetreatAttendanceBody'

const statsMock = vi.hoisted(() => vi.fn())
const setMock = vi.hoisted(() => vi.fn())
const navigateMock = vi.hoisted(() => vi.fn())

vi.mock('#/repositories/retreatAttendanceRepo', () => ({
  retreatAttendanceRepo: { stats: statsMock },
}))
vi.mock('#/use-cases/setRetreatAttendance', () => ({ setRetreatAttendance: setMock }))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useNavigate: () => navigateMock,
}))

beforeAll(stubMantineBrowserApis)

const retreat: Retreat = {
  id: 'r1',
  type: 'giao_doan',
  orgUnitId: 'gd-i',
  name: 'Khóa tu',
  diaDiem: '',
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
  status: 'finalized',
  createdBy: 'admin-uid',
  createdAt: '2026-07-19T10:00:00.000Z',
  updatedAt: '2026-07-19T10:00:00.000Z',
}

const claims: AuthClaims = { role: 'giao_doan_admin', orgUnitId: 'gd-i' }

function session(id: string, date: string, elapsed: boolean): AttendanceSessionSummary {
  return {
    id,
    date,
    buoi: 'sang',
    startTime: '07:00',
    endTime: '09:00',
    noiDung: '',
    presentCount: elapsed ? 8 : 0,
    totalCount: 10,
    rate: elapsed ? 0.8 : null,
    elapsed,
  }
}

function memberStat(overrides: Partial<AttendanceMemberStat>): AttendanceMemberStat {
  return {
    registrationId: 'reg-1',
    phapDanh: 'Tịnh Tuệ',
    theDanh: 'Nguyễn A',
    sanghaType: 'tang',
    giaoPhamHePhaiRank: null,
    orgUnitId: 'gd-i',
    orgUnitName: 'Giáo đoàn I',
    presentCount: 1,
    elapsedCount: 2,
    rate: 0.5,
    bySession: { s1: true, s2: false },
    ...overrides,
  }
}

const stats: AttendanceStats = {
  officialCount: 10,
  elapsedSessionCount: 2,
  totalSessionCount: 4,
  averageRate: 0.85,
  belowThresholdCount: 3,
  sessions: [session('s1', '2027-01-05', true), session('s2', '2027-01-06', true), session('s3', '2099-01-07', false)],
  members: [
    memberStat({}),
    memberStat({
      registrationId: 'reg-2',
      phapDanh: 'Tịnh Hạnh',
      theDanh: null,
      presentCount: 2,
      rate: 1,
      bySession: { s1: true, s2: true },
    }),
  ],
  absentBySession: {
    s1: [
      {
        registrationId: 'reg-9',
        phapDanh: 'Vắng Mặt',
        theDanh: null,
        sanghaType: 'tang',
        giaoPhamHePhaiRank: null,
        orgUnitName: 'Giáo đoàn II',
      },
    ],
  },
}

function renderBody(overrides: Partial<Retreat> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme} defaultColorScheme="light">
        <RetreatAttendanceBody retreat={{ ...retreat, ...overrides }} claims={claims} />
      </MantineProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  statsMock.mockReset().mockResolvedValue(stats)
  setMock.mockReset().mockResolvedValue({})
  navigateMock.mockReset()
})

afterEach(cleanup)

describe('RetreatAttendanceBody', () => {
  it('asks to finalize first and loads nothing before the list is frozen', () => {
    renderBody({ status: 'open' })
    expect(screen.getByText(m.retreat_attendance_not_finalized())).toBeTruthy()
    expect(statsMock).not.toHaveBeenCalled()
  })

  it('shows the quick stats and scopes a giáo đoàn caller to its org unit', async () => {
    renderBody()
    expect(await screen.findByText('85%')).toBeTruthy()
    expect(screen.getByText(m.retreat_attendance_elapsed_of_total({ elapsed: 2, total: 4 }))).toBeTruthy()
    expect(screen.getByText('3')).toBeTruthy()
    expect(statsMock).toHaveBeenCalledWith({ retreatId: 'r1', orgUnitId: 'gd-i' })
  })

  it('flags members below 80% and filters by name without accents', async () => {
    const user = userEvent.setup()
    renderBody()
    const low = await screen.findByText('50%')
    expect(low.getAttribute('data-low')).toBe('true')
    expect(screen.getByText('100%').getAttribute('data-low')).toBe('false')

    await user.type(screen.getByPlaceholderText(m.retreat_attendance_filter_member()), 'hanh')
    expect(screen.queryByText('Tịnh Tuệ')).toBeNull()
    expect(screen.getByText('Tịnh Hạnh')).toBeTruthy()
  })

  it('lists the absent members of a session', async () => {
    const user = userEvent.setup()
    renderBody()
    const links = await screen.findAllByRole('button', { name: m.retreat_attendance_absent_list() })
    // Only elapsed sessions have an absent list.
    expect(links).toHaveLength(2)
    await user.click(links[0])
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Vắng Mặt')).toBeTruthy()
  })

  it('saves only the toggled sessions of a member', async () => {
    const user = userEvent.setup()
    renderBody()
    const edit = await screen.findAllByRole('button', { name: m.retreat_attendance_edit() })
    await user.click(edit[0])
    const dialog = await screen.findByRole('dialog')
    const switches = within(dialog).getAllByRole('switch')
    expect(switches).toHaveLength(2)
    await user.click(switches[1])
    await user.click(within(dialog).getByRole('button', { name: m.retreat_attendance_edit_save() }))

    expect(setMock).toHaveBeenCalledTimes(1)
    expect(setMock).toHaveBeenCalledWith({
      claims,
      retreatId: 'r1',
      sessionId: 's2',
      registrationId: 'reg-1',
      present: true,
    })
  })

  it('is view-only once the retreat is finished', async () => {
    renderBody({ status: 'finished' })
    expect(await screen.findByText(m.retreat_attendance_finished_readonly())).toBeTruthy()
    expect(screen.queryByRole('button', { name: m.retreat_attendance_edit() })).toBeNull()
  })

  it('opens the scan page for this retreat', async () => {
    const user = userEvent.setup()
    renderBody()
    await user.click(await screen.findByRole('button', { name: m.retreat_attendance_open_scan() }))
    expect(navigateMock).toHaveBeenCalledWith({
      to: '/admin/diem-danh',
      search: { retreatId: 'r1' },
    })
  })
})
