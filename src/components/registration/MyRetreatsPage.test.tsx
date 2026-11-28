import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { m } from '#/paraglide/messages'
import type { MyRetreatListItem } from '#/repositories/publicRetreatRepo'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { theme } from '../../theme'
import { MyRetreatsPage } from './MyRetreatsPage'

beforeAll(stubMantineBrowserApis)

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
  }
}

function renderPage(props: Partial<React.ComponentProps<typeof MyRetreatsPage>> = {}) {
  return render(
    <MantineProvider theme={theme} defaultColorScheme="light">
      <MyRetreatsPage items={[item()]} {...props} />
    </MantineProvider>,
  )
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

  it('omits the electronic card without a session and leaves the certificate slot empty', () => {
    const { container } = renderPage()

    expect(container.querySelector('[data-slot="electronic-card"]')).toBeNull()
    expect(container.querySelector('[data-slot="certificate"]')?.childElementCount).toBe(0)
  })

  it('shows the empty, loading and error states', () => {
    const { rerender } = renderPage({ items: [] })
    expect(screen.getByText(m.retreat_portal_list_empty())).toBeTruthy()

    rerender(
      <MantineProvider theme={theme} defaultColorScheme="light">
        <MyRetreatsPage items={[]} error={m.retreat_portal_error_generic()} />
      </MantineProvider>,
    )
    expect(screen.getByText(m.retreat_portal_error_generic())).toBeTruthy()
    expect(screen.queryByText(m.retreat_portal_list_empty())).toBeNull()
  })
})
