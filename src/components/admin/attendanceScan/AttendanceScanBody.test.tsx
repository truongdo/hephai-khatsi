import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { act } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  AttendanceAssignment,
  AttendanceScanResult,
  AttendanceSessionSummary,
} from '#/domain/retreatAttendance'
import { m } from '#/paraglide/messages'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { theme } from '../../../theme'
import { AttendanceScanBody } from './AttendanceScanBody'

const scanner = vi.hoisted(() => ({
  onDecode: null as null | ((result: { data: string }) => void),
}))
const scanMock = vi.hoisted(() => vi.fn())
const markMock = vi.hoisted(() => vi.fn())
const searchMock = vi.hoisted(() => vi.fn())

vi.mock('qr-scanner', () => ({
  default: class {
    constructor(_video: unknown, onDecode: (result: { data: string }) => void) {
      scanner.onDecode = onDecode
    }
    start = async () => {}
    stop() {}
    destroy() {}
  },
}))
vi.mock('#/use-cases/scanRetreatAttendance', () => ({ scanRetreatAttendance: scanMock }))
vi.mock('#/use-cases/markRetreatAttendanceByName', () => ({
  markRetreatAttendanceByName: markMock,
}))
vi.mock('#/repositories/retreatAttendanceRepo', () => ({
  retreatAttendanceRepo: { search: searchMock },
}))

beforeAll(stubMantineBrowserApis)

const member = {
  registrationId: 'reg-1',
  phapDanh: 'Tịnh Tuệ',
  theDanh: 'Nguyễn A',
  sanghaType: 'tang',
  giaoPhamHePhaiRank: null,
  orgUnitName: 'Giáo đoàn I',
}

const session: AttendanceSessionSummary = {
  id: 's1',
  date: '2027-01-05',
  buoi: 'sang',
  startTime: '07:00',
  endTime: '09:00',
  noiDung: '',
  presentCount: 3,
  totalCount: 10,
  rate: 0.3,
  elapsed: true,
}

function makeAssignment(overrides: Partial<AttendanceAssignment> = {}): AttendanceAssignment {
  return {
    retreatId: 'r1',
    name: 'Khóa tu',
    status: 'finalized',
    thoiGianBatDau: '',
    thoiGianKetThuc: '',
    diaDiem: '',
    todaySessions: [session],
    currentSessionId: 's1',
    ...overrides,
  }
}

function result(overrides: Partial<AttendanceScanResult>): AttendanceScanResult {
  return {
    status: 'recorded',
    member,
    recordedAt: '2027-01-05T00:30:00.000Z',
    alreadyAt: null,
    presentCount: 4,
    totalCount: 10,
    ...overrides,
  }
}

function renderBody(assignment = makeAssignment()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme} defaultColorScheme="light">
        <AttendanceScanBody assignment={assignment} />
      </MantineProvider>
    </QueryClientProvider>,
  )
}

async function decode(token: string) {
  await waitFor(() => expect(scanner.onDecode).not.toBeNull())
  act(() => scanner.onDecode?.({ data: token }))
}

function setOnline(online: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: online })
}

beforeEach(() => {
  scanner.onDecode = null
  scanMock.mockReset()
  markMock.mockReset()
  searchMock.mockReset()
  setOnline(true)
})

afterEach(cleanup)

describe('AttendanceScanBody', () => {
  it('shows the current session with its present count', () => {
    renderBody()
    expect(screen.getByText(m.retreat_attendance_present_total({ present: 3, total: 10 }))).toBeTruthy()
    expect(screen.getByText(m.retreat_attendance_change_session())).toBeTruthy()
  })

  it('asks to pick a session when none is current', () => {
    renderBody(makeAssignment({ currentSessionId: null }))
    expect(screen.getByText(m.retreat_attendance_no_current_session())).toBeTruthy()
    expect(screen.getByRole('combobox', { name: m.retreat_attendance_pick_session() })).toBeTruthy()
  })

  it('shows a green panel with the member', async () => {
    scanMock.mockResolvedValue(result({ status: 'recorded' }))
    renderBody()
    await decode('token-a')

    const panel = await screen.findByRole('status')
    expect(panel.getAttribute('data-status')).toBe('recorded')
    expect(panel.textContent).toContain('Tịnh Tuệ')
    expect(panel.textContent).toContain('Giáo đoàn I')
    expect(scanMock).toHaveBeenCalledWith({ retreatId: 'r1', sessionId: 's1', qrToken: 'token-a' })
  })

  it('shows a yellow panel when already recorded and a red one when invalid', async () => {
    scanMock.mockResolvedValueOnce(
      result({ status: 'already', alreadyAt: '2027-01-05T00:10:00.000Z', recordedAt: null }),
    )
    renderBody()
    await decode('token-a')
    expect((await screen.findByRole('status')).getAttribute('data-status')).toBe('already')

    scanMock.mockResolvedValueOnce(result({ status: 'invalid', member: null }))
    await decode('token-b')
    await waitFor(() =>
      expect(screen.getByRole('status').getAttribute('data-status')).toBe('invalid'),
    )
    expect(screen.getByText(m.retreat_attendance_result_invalid())).toBeTruthy()
  })

  it('ignores the same token scanned again within two seconds', async () => {
    scanMock.mockResolvedValue(result({ status: 'recorded' }))
    renderBody()
    await decode('token-a')
    await screen.findByRole('status')
    await decode('token-a')
    expect(scanMock).toHaveBeenCalledTimes(1)
  })

  it('reports offline without sending the scan', async () => {
    setOnline(false)
    renderBody()
    await decode('token-a')
    expect((await screen.findByRole('alert')).textContent).toBe(m.retreat_attendance_offline())
    expect(scanMock).not.toHaveBeenCalled()
  })

  it('reports offline when the request fails at the network', async () => {
    scanMock.mockRejectedValue(new TypeError('Failed to fetch'))
    renderBody()
    await decode('token-a')
    expect((await screen.findByRole('alert')).textContent).toBe(m.retreat_attendance_offline())
  })

  it('marks present from the name search with 16px input', async () => {
    const user = userEvent.setup()
    searchMock.mockResolvedValue({
      items: [
        { ...member, present: false, recordedAt: null },
        { ...member, registrationId: 'reg-2', phapDanh: 'Tịnh Hạnh', present: true, recordedAt: 'x' },
      ],
    })
    markMock.mockResolvedValue(result({ status: 'recorded', presentCount: 4 }))
    renderBody()

    await user.click(screen.getByRole('button', { name: m.retreat_attendance_search_button() }))
    const input = await screen.findByPlaceholderText(m.retreat_attendance_search_placeholder())
    expect(input.style.fontSize).toBe('16px')
    await user.type(input, 'Tinh')

    await user.click(await screen.findByRole('button', { name: m.retreat_attendance_mark_present() }))
    expect(markMock).toHaveBeenCalledWith({
      retreatId: 'r1',
      sessionId: 's1',
      registrationId: 'reg-1',
    })
    expect(screen.getAllByText(m.retreat_attendance_already_present())).toHaveLength(2)
    expect(searchMock).toHaveBeenCalledWith({ retreatId: 'r1', sessionId: 's1', q: 'Tinh' })
  })
})
