import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthClaims } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import { m } from '#/paraglide/messages'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { sampleRetreat } from '#/test/retreatRegistrationFixtures'
import { theme } from '../../../../theme'
import { GiaoDoanFinalizeBar } from './GiaoDoanFinalizeBar'

const mocks = vi.hoisted(() => ({ repo: { finalize: vi.fn() } }))

vi.mock('#/repositories/retreatOrgListRepo', () => ({ retreatOrgListRepo: mocks.repo }))

const closedRetreat: Retreat = { ...sampleRetreat, status: 'closed' }
const gdAdmin: AuthClaims = { role: 'giao_doan_admin', orgUnitId: 'gd-i' }

function renderBar(props: { retreat?: Retreat; claims?: AuthClaims; pendingCount: number | null }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme}>
        <GiaoDoanFinalizeBar
          retreat={props.retreat ?? closedRetreat}
          claims={props.claims ?? gdAdmin}
          pendingCount={props.pendingCount}
        />
      </MantineProvider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

const finalizeButton = () => screen.queryByRole('button', { name: m.retreat_orglist_finalize() })

beforeAll(stubMantineBrowserApis)

beforeEach(() => {
  mocks.repo.finalize.mockReset()
  mocks.repo.finalize.mockResolvedValue({
    retreat: { ...closedRetreat, status: 'finalized' },
    officialCount: 2,
    notOfficialCount: 0,
  })
})

afterEach(cleanup)

describe('GiaoDoanFinalizeBar', () => {
  it('finalizes a closed retreat with nothing pending after confirming', async () => {
    const user = renderBar({ pendingCount: 0 })

    await user.click(finalizeButton() as HTMLElement)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByText(m.retreat_orglist_finalize_not_accepted())).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: m.retreat_orglist_finalize_confirm() }))

    await vi.waitFor(() => expect(mocks.repo.finalize).toHaveBeenCalledWith({ retreatId: 'r1' }))
  })

  it('disables the button while registrations are pending', () => {
    renderBar({ pendingCount: 2 })

    expect((finalizeButton() as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(m.retreat_orglist_block_pending())).toBeTruthy()
  })

  it('is hidden before registration closes and for another giáo đoàn admin', () => {
    renderBar({ retreat: { ...closedRetreat, status: 'open' }, pendingCount: 0 })
    expect(finalizeButton()).toBeNull()
    cleanup()

    renderBar({ claims: { role: 'giao_doan_admin', orgUnitId: 'gd-ii' }, pendingCount: 0 })
    expect(finalizeButton()).toBeNull()
  })
})
