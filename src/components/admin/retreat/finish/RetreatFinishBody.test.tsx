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
import { m } from '#/paraglide/messages'
import type { FinishSummary } from '#/repositories/retreatFinishRepo'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { theme } from '../../../../theme'
import { RetreatFinishBody } from './RetreatFinishBody'

const previewMock = vi.hoisted(() => vi.fn())
const summaryMock = vi.hoisted(() => vi.fn())
const finishMock = vi.hoisted(() => vi.fn())
const exportMock = vi.hoisted(() => vi.fn())
const downloadCertsMock = vi.hoisted(() => vi.fn())

vi.mock('#/repositories/retreatFinishRepo', () => ({
  retreatFinishRepo: { preview: previewMock, summary: summaryMock },
}))
vi.mock('#/use-cases/finishRetreat', () => ({ finishRetreat: finishMock }))
vi.mock('#/use-cases/exportRetreatReport', () => ({ exportRetreatReport: exportMock }))
vi.mock('#/use-cases/downloadRetreatCertificates', () => ({
  downloadRetreatCertificates: downloadCertsMock,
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

const preview = {
  futureSessionCount: 1,
  elapsedSessionCount: 3,
  historyCount: 9,
  passedCount: 7,
  notPassedCount: 2,
  certificateCount: 6,
}

const summary: FinishSummary = {
  retreat: {
    id: 'r1',
    name: 'Khóa tu',
    type: 'giao_doan',
    loai: 'truyen_thong',
    code: 'abc123',
    diaDiem: '',
    startDate: '2027-01-05',
    endDate: '2027-01-15',
    status: 'finished',
    certificate: { enabled: true, minRatePct: 80 },
  },
  registeredCount: 12,
  approvedCount: 11,
  officialCount: 10,
  presentCount: 9,
  passedCount: 7,
  certificateCount: 6,
  averageRate: 0.85,
  orgs: [
    {
      orgUnitId: 'gd-i',
      orgUnitName: 'Giáo đoàn I',
      orgUnitSortOrder: 1,
      registeredCount: 12,
      approvedCount: 11,
      officialCount: 10,
      presentCount: 9,
      passedCount: 7,
      certificateCount: 6,
      averageRate: 0.85,
    },
  ],
  sessions: [],
  members: [],
}

function renderBody(overrides: Partial<Retreat> = {}, withClaims: AuthClaims = claims) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme} defaultColorScheme="light">
        <RetreatFinishBody retreat={{ ...retreat, ...overrides }} claims={withClaims} />
      </MantineProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  previewMock.mockReset().mockResolvedValue({ preview })
  summaryMock.mockReset().mockResolvedValue(summary)
  finishMock.mockReset().mockResolvedValue({ retreat: { ...retreat, status: 'finished' } })
  exportMock.mockReset().mockResolvedValue(undefined)
  downloadCertsMock.mockReset().mockResolvedValue(undefined)
})

afterEach(cleanup)

describe('RetreatFinishBody', () => {
  it('asks to finalize first and loads nothing before the list is frozen', () => {
    renderBody({ status: 'closed' })
    expect(screen.getByText(m.retreat_finish_not_finalized())).toBeTruthy()
    expect(previewMock).not.toHaveBeenCalled()
    expect(summaryMock).not.toHaveBeenCalled()
  })

  it('offers the finish button to the organizer only', () => {
    renderBody({}, { role: 'giao_doan_admin', orgUnitId: 'gd-ii' })
    expect(screen.queryByRole('button', { name: m.retreat_finish_button() })).toBeNull()
    expect(screen.getByText(m.retreat_finish_organizer_only())).toBeTruthy()
  })

  it('shows the preview counts and finishes on confirm', async () => {
    const user = userEvent.setup()
    renderBody()
    await user.click(screen.getByRole('button', { name: m.retreat_finish_button() }))

    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(m.retreat_finish_confirm_body_history({ count: 9 }))).toBeTruthy()
    expect(within(dialog).getByText(m.retreat_finish_confirm_body_passed({ passed: 7, notPassed: 2 }))).toBeTruthy()
    expect(within(dialog).getByText(m.retreat_finish_confirm_body_future({ count: 1 }))).toBeTruthy()
    expect(within(dialog).getByText(m.retreat_finish_confirm_body_certs({ count: 6 }))).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: m.retreat_finish_confirm_ok() }))
    expect(finishMock).toHaveBeenCalledWith({ claims, retreat: expect.objectContaining({ id: 'r1' }) })
  })

  it('shows the summary and exports the report once finished', async () => {
    const user = userEvent.setup()
    renderBody({ status: 'finished' })
    expect(await screen.findByText('Giáo đoàn I')).toBeTruthy()
    expect(screen.getAllByText('12').length).toBeGreaterThan(0)
    expect(summaryMock).toHaveBeenCalledWith({ retreatId: 'r1' })
    expect(screen.queryByRole('button', { name: m.retreat_finish_button() })).toBeNull()

    await user.click(screen.getByRole('button', { name: m.retreat_finish_export() }))
    expect(exportMock).toHaveBeenCalledWith({ retreatId: 'r1', summary })
  })

  it('downloads all certificates as one PDF', async () => {
    const user = userEvent.setup()
    renderBody({ status: 'finished' })
    await user.click(await screen.findByRole('button', { name: m.retreat_finish_download_certs() }))
    expect(downloadCertsMock).toHaveBeenCalledWith({ retreatId: 'r1', retreatCode: 'abc123' })
  })

  it('shows an error when the certificates cannot be downloaded', async () => {
    const user = userEvent.setup()
    downloadCertsMock.mockRejectedValue(new Error('boom'))
    renderBody({ status: 'finished' })
    await user.click(await screen.findByRole('button', { name: m.retreat_finish_download_certs() }))
    expect(await screen.findByText(m.retreat_certificate_download_all_error())).toBeTruthy()
  })

  it('disables the certificate download when none were issued', async () => {
    summaryMock.mockResolvedValue({ ...summary, certificateCount: 0 })
    renderBody({ status: 'finished' })
    const button = await screen.findByRole('button', { name: m.retreat_finish_download_certs() })
    expect((button as HTMLButtonElement).disabled).toBe(true)
  })
})
