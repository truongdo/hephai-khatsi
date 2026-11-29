import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { m } from '#/paraglide/messages'
import type { MyRetreatListItem } from '#/repositories/publicRetreatRepo'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { theme } from '../../theme'
import { MyRetreatsPage } from './MyRetreatsPage'

const downloadMock = vi.hoisted(() => vi.fn())

vi.mock('#/use-cases/downloadMyRetreatCertificate', () => ({
  downloadMyRetreatCertificate: downloadMock,
}))

beforeAll(stubMantineBrowserApis)

beforeEach(() => {
  downloadMock.mockReset().mockResolvedValue(undefined)
})

function item(overrides: Partial<MyRetreatListItem['registration']> = {}, displayStatus: MyRetreatListItem['displayStatus'] = 'pending'): MyRetreatListItem {
  return {
    registration: {
      id: 'r1_m1',
      retreatId: 'r1',
      memberId: 'm1',
      orgUnitId: 'gd-i',
      registeredVia: 'self',
      registeredBy: null,
      extraAnswers: {},
      status: 'pending',
      participation: null,
      rejectionReason: null,
      approvedBy: null,
      approvedAt: null,
      room: null,
      qrToken: null,
      withdrawReason: null,
      cancelledBy: null,
      cancelledAt: null,
      createdAt: '2026-07-20T03:00:00.000Z',
      updatedAt: '2026-07-20T03:00:00.000Z',
      ...overrides,
    },
    retreat: {
      id: 'r1',
      name: 'Khóa tu mùa hè',
      type: 'giao_doan',
      orgUnitId: 'gd-i',
      diaDiem: 'Chùa A',
      thoiGianBatDau: '2026-08-01T08:00:00.000Z',
      thoiGianKetThuc: '2026-08-10T18:00:00.000Z',
      status: 'open',
    },
    displayStatus,
    certificateNumber: null,
  }
}

function finishedItem(): MyRetreatListItem {
  const base = item({ status: 'approved', participation: 'completed' }, 'completed')
  return {
    ...base,
    retreat: { ...base.retreat, status: 'finished' },
    certificateNumber: 'KT-2026-hpf-0001',
  }
}

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

function wrap(children: React.ReactNode) {
  return (
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme} defaultColorScheme="light">
        {children}
      </MantineProvider>
    </QueryClientProvider>
  )
}

function renderPage(props: Partial<React.ComponentProps<typeof MyRetreatsPage>> = {}) {
  return render(wrap(<MyRetreatsPage items={[item()]} {...props} />))
}

describe('MyRetreatsPage', () => {
  it('shows the retreat, its status and a cancel action while pending', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    renderPage({ onCancel })

    expect(screen.getByText('Khóa tu mùa hè')).toBeTruthy()
    expect(screen.getByText(m.retreat_portal_status_pending())).toBeTruthy()

    await user.click(screen.getByRole('button', { name: m.retreat_portal_cancel() }))
    expect(onCancel).toHaveBeenCalledWith('r1_m1')
  })

  it('shows participation status and room, without cancel, once approved', () => {
    renderPage({
      items: [item({ status: 'approved', participation: 'official', room: 'A12' }, 'official')],
      onCancel: vi.fn(),
    })

    expect(screen.getByText(m.retreat_portal_status_official())).toBeTruthy()
    expect(screen.getByText(m.retreat_portal_room({ room: 'A12' }))).toBeTruthy()
    expect(screen.queryByRole('button', { name: m.retreat_portal_cancel() })).toBeNull()
  })

  it('omits the electronic card and certificate download without a session', () => {
    const { container } = renderPage({
      items: [finishedItem()],
    })

    expect(container.querySelector('[data-slot="electronic-card"]')).toBeNull()
    expect(container.querySelector('[data-slot="certificate"]')).toBeNull()
  })

  it('offers the certificate download once the retreat finished and the member completed it', async () => {
    const user = userEvent.setup()
    renderPage({ items: [finishedItem()], sessionToken: 'tok' })

    await user.click(screen.getByRole('button', { name: m.retreat_certificate_download() }))
    expect(downloadMock).toHaveBeenCalledWith({ sessionToken: 'tok', registrationId: 'r1_m1' })
  })

  it('shows no certificate download without a certificate number', () => {
    const base = finishedItem()
    renderPage({ items: [{ ...base, certificateNumber: null }], sessionToken: 'tok' })
    expect(screen.queryByRole('button', { name: m.retreat_certificate_download() })).toBeNull()
  })

  it('shows an error when the certificate cannot be downloaded', async () => {
    const user = userEvent.setup()
    downloadMock.mockRejectedValueOnce(new Error('boom'))
    renderPage({ items: [finishedItem()], sessionToken: 'tok' })

    await user.click(screen.getByRole('button', { name: m.retreat_certificate_download() }))
    expect(await screen.findByText(m.retreat_certificate_download_error())).toBeTruthy()
  })

  it('shows the empty, loading and error states', () => {
    const { rerender } = renderPage({ items: [] })
    expect(screen.getByText(m.retreat_portal_list_empty())).toBeTruthy()

    rerender(wrap(<MyRetreatsPage items={[]} error={m.retreat_portal_error_generic()} />))
    expect(screen.getByText(m.retreat_portal_error_generic())).toBeTruthy()
    expect(screen.queryByText(m.retreat_portal_list_empty())).toBeNull()
  })
})
