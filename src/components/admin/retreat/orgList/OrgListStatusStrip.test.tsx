import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthClaims } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import type { OrgListStatus, RetreatOrgList } from '#/domain/retreatOrgList'
import { m } from '#/paraglide/messages'
import type { ListOrgListsResult, OrgListSummaryItem } from '#/repositories/retreatOrgListRepo'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { sampleRetreat } from '#/test/retreatRegistrationFixtures'
import { theme } from '../../../../theme'
import { OrgListStatusStrip } from './OrgListStatusStrip'

const mocks = vi.hoisted(() => ({
  repo: { list: vi.fn(), send: vi.fn() },
}))

vi.mock('#/repositories/retreatOrgListRepo', () => ({ retreatOrgListRepo: mocks.repo }))

const hePhaiRetreat: Retreat = { ...sampleRetreat, type: 'he_phai', orgUnitId: null, status: 'closed' }
const gdAdmin: AuthClaims = { role: 'giao_doan_admin', orgUnitId: 'gd-i' }
const secretary: AuthClaims = { role: 'he_phai_secretary', orgUnitId: null }

function orgList(status: OrgListStatus, overrides: Partial<RetreatOrgList> = {}): RetreatOrgList {
  return {
    retreatId: 'r1',
    orgUnitId: 'gd-i',
    status,
    sentBy: 'gd-uid',
    sentAt: '2026-08-01T03:00:00.000Z',
    approvedCount: 3,
    returnNote: null,
    decidedBy: null,
    decidedAt: null,
    version: 1,
    ...overrides,
  }
}

function orgItem(overrides: Partial<OrgListSummaryItem> = {}): OrgListSummaryItem {
  return {
    orgUnit: { id: 'gd-i', name: 'Giáo đoàn I', sortOrder: 1 },
    list: null,
    registrationCount: 3,
    approvedCount: 3,
    pendingCount: 0,
    ...overrides,
  }
}

function mockList(item: OrgListSummaryItem) {
  const result: ListOrgListsResult = {
    items: [item],
    notAcceptedOrgUnits: [],
    acceptedListCount: 0,
    accepted: null,
  }
  mocks.repo.list.mockResolvedValue(result)
}

function renderStrip(props: { retreat?: Retreat; claims?: AuthClaims; orgUnitId?: string | null } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme}>
        <OrgListStatusStrip
          retreat={props.retreat ?? hePhaiRetreat}
          claims={props.claims ?? gdAdmin}
          orgUnitId={props.orgUnitId === undefined ? 'gd-i' : props.orgUnitId}
        />
      </MantineProvider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

const sendButton = () => screen.findByRole('button', { name: m.retreat_orglist_send() })

beforeAll(stubMantineBrowserApis)

beforeEach(() => {
  mocks.repo.list.mockReset()
  mocks.repo.send.mockReset()
  mocks.repo.send.mockResolvedValue(orgList('da_gui'))
})

afterEach(cleanup)

describe('OrgListStatusStrip', () => {
  it('shows an unsent list with an enabled send button and sends after confirming', async () => {
    mockList(orgItem())
    const user = renderStrip()

    expect(await screen.findByText(m.retreat_orglist_status_chua_gui())).toBeTruthy()
    const button = await sendButton()
    expect((button as HTMLButtonElement).disabled).toBe(false)

    await user.click(button)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(m.retreat_orglist_send_body({ count: 3 }))).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: m.retreat_orglist_send_confirm() }))

    await vi.waitFor(() =>
      expect(mocks.repo.send).toHaveBeenCalledWith({ retreatId: 'r1', orgUnitId: 'gd-i' }),
    )
  })

  it('disables sending while registrations are still pending and says why', async () => {
    mockList(orgItem({ pendingCount: 2 }))
    renderStrip()

    expect(((await sendButton()) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(m.retreat_orglist_block_pending())).toBeTruthy()
  })

  it('disables sending before registration is closed', async () => {
    mockList(orgItem())
    renderStrip({ retreat: { ...hePhaiRetreat, status: 'open' } })

    expect(((await sendButton()) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(m.retreat_orglist_block_not_closed())).toBeTruthy()
  })

  it('shows the return note and lets the list be sent again', async () => {
    mockList(orgItem({ list: orgList('da_tra_lai', { returnNote: 'Thiếu 2 người' }) }))
    renderStrip()

    expect(await screen.findByText(m.retreat_orglist_strip_return_note({ note: 'Thiếu 2 người' }))).toBeTruthy()
    expect(((await sendButton()) as HTMLButtonElement).disabled).toBe(false)
  })

  it('shows a sent list without a send button', async () => {
    mockList(orgItem({ list: orgList('da_gui') }))
    renderStrip()

    expect(await screen.findByText(m.retreat_orglist_status_da_gui())).toBeTruthy()
    expect(screen.queryByRole('button', { name: m.retreat_orglist_send() })).toBeNull()
  })

  it('points hệ phái to Tổng hợp without loading anything while no Giáo đoàn is picked', () => {
    renderStrip({ claims: secretary, orgUnitId: null })

    expect(screen.getByText(m.retreat_orglist_strip_hephai_info())).toBeTruthy()
    expect(mocks.repo.list).not.toHaveBeenCalled()
  })

  it('lets hệ phái send on behalf of the Giáo đoàn it filtered on', async () => {
    mockList(orgItem({ orgUnit: { id: 'gd-ii', name: 'Giáo đoàn II', sortOrder: 2 } }))
    const user = renderStrip({ claims: secretary, orgUnitId: 'gd-ii' })

    await user.click(await sendButton())
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: m.retreat_orglist_send_confirm() }),
    )
    await vi.waitFor(() =>
      expect(mocks.repo.send).toHaveBeenCalledWith({ retreatId: 'r1', orgUnitId: 'gd-ii' }),
    )
  })
})
