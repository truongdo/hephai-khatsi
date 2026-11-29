import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { m } from '#/paraglide/messages'
import type { MyRetreatListItem } from '#/repositories/publicRetreatRepo'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { theme } from '../../../theme'
import { ElectronicCard } from './ElectronicCard'

beforeAll(stubMantineBrowserApis)

vi.mock('#/components/admin/pdf/card/buildCardQrDataUrl', () => ({
  buildCardQrDataUrl: async () => 'data:image/png;base64,qq',
}))

function item(overrides: Partial<MyRetreatListItem['registration']> = {}): MyRetreatListItem {
  return {
    registration: {
      id: 'reg-1',
      retreatId: 'r1',
      memberId: 'm1',
      orgUnitId: 'gd-i',
      status: 'approved',
      participation: 'official',
      room: 'P.1',
      qrToken: 'b'.repeat(64),
      withdrawReason: null,
      registeredVia: 'self',
      registeredBy: null,
      approvedBy: 'x',
      approvedAt: '2026-07-01T00:00:00.000Z',
      rejectionReason: null,
      cancelledBy: null,
      cancelledAt: null,
      extraAnswers: {},
      createdAt: '2026-07-01T00:00:00.000Z',
      updatedAt: '2026-07-01T00:00:00.000Z',
      ...overrides,
    },
    retreat: {
      id: 'r1',
      name: 'Khoa Tu',
      type: 'giao_doan',
      orgUnitId: 'gd-i',
      diaDiem: 'TX',
      thoiGianBatDau: '2026-08-01',
      thoiGianKetThuc: '2026-08-03',
      status: 'finalized',
    },
    displayStatus: 'official',
    certificateNumber: null,
  }
}

function renderCard(listItem: MyRetreatListItem) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MantineProvider theme={theme} defaultColorScheme="light">
        <ElectronicCard item={listItem} />
      </MantineProvider>
    </QueryClientProvider>,
  )
}

describe('ElectronicCard (R35, AC29)', () => {
  it('shows the QR card for an official finalized registration', async () => {
    renderCard(item())
    expect(screen.getByText(m.retreat_card_electronic_title())).toBeTruthy()
    await waitFor(() => {
      expect(screen.getByAltText('QR')).toBeTruthy()
    })
  })

  it('hides when withdrawn or finished', () => {
    const { container: a } = renderCard(item({ participation: 'withdrawn', qrToken: null }))
    expect(a.querySelector('[data-slot="electronic-card"]')).toBeNull()

    const finished = item()
    finished.retreat = { ...finished.retreat, status: 'finished' }
    const { container: b } = renderCard(finished)
    expect(b.querySelector('[data-slot="electronic-card"]')).toBeNull()
  })
})
