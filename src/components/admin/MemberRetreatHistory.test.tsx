import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MemberRetreatHistory as HistoryItem } from '#/domain/memberRetreatHistory'
import { m } from '#/paraglide/messages'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { theme } from '../../theme'
import { MemberRetreatHistory } from './MemberRetreatHistory'

const historyMock = vi.hoisted(() => vi.fn())

vi.mock('#/repositories/retreatFinishRepo', () => ({
  retreatFinishRepo: { historyByMember: historyMock },
}))

beforeAll(stubMantineBrowserApis)

function item(overrides: Partial<HistoryItem>): HistoryItem {
  return {
    id: 'h1',
    memberId: 'm1',
    retreatId: 'r1',
    type: 'giao_doan',
    loai: 'truyen_thong',
    name: 'Khoá tu mùa xuân',
    startDate: '2027-01-05',
    endDate: '2027-01-15',
    rate: 0.85,
    certificateNumber: 'KT-2027-ABC-0001',
    createdAt: '2027-01-16T00:00:00.000Z',
    ...overrides,
  }
}

function renderHistory() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme} defaultColorScheme="light">
        <MemberRetreatHistory memberId="m1" />
      </MantineProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => historyMock.mockReset())
afterEach(cleanup)

describe('MemberRetreatHistory', () => {
  it('lists the retreats the system recorded', async () => {
    historyMock.mockResolvedValue({
      items: [
        item({}),
        item({
          id: 'h2',
          name: 'Khoá tu hệ phái',
          type: 'he_phai',
          startDate: '2026-08-01',
          endDate: '2026-08-07',
          rate: null,
          certificateNumber: null,
        }),
      ],
    })
    renderHistory()
    expect(await screen.findByText('Khoá tu mùa xuân')).toBeTruthy()
    expect(screen.getByText(m.retreat_finish_history_title())).toBeTruthy()
    expect(screen.getByText('05/01/2027 – 15/01/2027')).toBeTruthy()
    expect(screen.getByText('01/08/2026 – 07/08/2026')).toBeTruthy()
    expect(screen.getByText('85%')).toBeTruthy()
    expect(screen.getByText('KT-2027-ABC-0001')).toBeTruthy()
    expect(screen.getByText(m.retreat_form_type_he_phai())).toBeTruthy()
    expect(historyMock).toHaveBeenCalledWith({ memberId: 'm1' })
  })

  it('says so when there is no history', async () => {
    historyMock.mockResolvedValue({ items: [] })
    renderHistory()
    expect(await screen.findByText(m.retreat_finish_history_empty())).toBeTruthy()
  })
})
