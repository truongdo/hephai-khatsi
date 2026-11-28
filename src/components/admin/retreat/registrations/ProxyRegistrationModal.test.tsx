import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthClaims } from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import type { Retreat } from '#/domain/retreat'
import { m } from '#/paraglide/messages'
import type { RegistrationMemberHit } from '#/repositories/retreatRegistrationRepo'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { makeRegistration, sampleRetreat } from '#/test/retreatRegistrationFixtures'
import { theme } from '../../../../theme'
import { ProxyRegistrationModal } from './ProxyRegistrationModal'

const mocks = vi.hoisted(() => ({
  repo: { create: vi.fn(), searchMembers: vi.fn() },
}))

vi.mock('#/repositories/retreatRegistrationRepo', () => ({
  retreatRegistrationRepo: mocks.repo,
}))

const retreat: Retreat = {
  ...sampleRetreat,
  extraFields: [{ key: 'note', label: 'Phương tiện', kind: 'short_text', required: true }],
}
const gdAdmin: AuthClaims = { role: 'giao_doan_admin', orgUnitId: 'gd-i' }

function hit(overrides: Partial<RegistrationMemberHit> & Pick<RegistrationMemberHit, 'id'>): RegistrationMemberHit {
  return {
    phapDanh: 'Giác Minh',
    theDanh: 'Lê Văn A',
    dienThoai: '0903123112',
    sanghaType: 'tang',
    giaoPhamHePhaiRank: 'ty_kheo',
    thoGioiTyKheoYear: 1992,
    haLap: 34,
    orgUnitId: 'gd-i',
    orgUnitName: 'Giáo đoàn I',
    registrationStatus: null,
    ...overrides,
  }
}

const FREE = hit({ id: 'm1' })
const TAKEN = hit({ id: 'm2', phapDanh: 'Giác Hạnh', theDanh: 'Trần Văn B', registrationStatus: 'pending' })

beforeAll(stubMantineBrowserApis)

beforeEach(() => {
  mocks.repo.create.mockReset()
  mocks.repo.create.mockResolvedValue(makeRegistration({ id: 'reg-new', memberId: 'm1', status: 'pending' }))
  mocks.repo.searchMembers.mockReset()
  mocks.repo.searchMembers.mockResolvedValue({ items: [FREE, TAKEN], nextCursor: null })
})

function renderModal(claims: AuthClaims = gdAdmin) {
  const onClose = vi.fn()
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme}>
        <ProxyRegistrationModal opened onClose={onClose} retreat={retreat} claims={claims} />
      </MantineProvider>
    </QueryClientProvider>,
  )
  return { onClose, user: userEvent.setup() }
}

const searchBox = () => screen.getByRole('textbox', { name: new RegExp(m.retreat_review_proxy_search_label()) })

describe('ProxyRegistrationModal', () => {
  it('does not search before two characters are typed', async () => {
    const { user } = renderModal()
    await user.type(searchBox(), 'G')
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(mocks.repo.searchMembers).not.toHaveBeenCalled()
  })

  it('searches once with the typed text and lists the hits', async () => {
    const { user } = renderModal()
    await user.type(searchBox(), 'Giác')
    expect(await screen.findByRole('radio', { name: /Giác Minh/ })).toBeTruthy()
    expect(mocks.repo.searchMembers).toHaveBeenCalledTimes(1)
    expect(mocks.repo.searchMembers).toHaveBeenCalledWith({ retreatId: 'r1', q: 'Giác' })
  })

  it('disables a member who already has a registration and shows its status', async () => {
    const { user } = renderModal()
    await user.type(searchBox(), 'Giác')
    const taken = await screen.findByRole('radio', { name: /Giác Hạnh/ })
    expect((taken as HTMLInputElement).disabled).toBe(true)
    expect(
      screen.getByText((text) => text.includes(m.retreat_review_proxy_registered({ status: 'Chờ duyệt' }))),
    ).toBeTruthy()
    expect(((await screen.findByRole('radio', { name: /Giác Minh/ })) as HTMLInputElement).disabled).toBe(false)
  })

  it('shows a message when nobody matches', async () => {
    mocks.repo.searchMembers.mockResolvedValue({ items: [], nextCursor: null })
    const { user } = renderModal()
    await user.type(searchBox(), 'xyz')
    expect(await screen.findByText(m.retreat_review_proxy_no_results())).toBeTruthy()
  })

  it('keeps the submit button disabled until a member is picked and the required answer is filled', async () => {
    const { user } = renderModal()
    const submit = screen.getByRole('button', { name: m.admin_retreat_registrations_proxy_submit() })
    expect((submit as HTMLButtonElement).disabled).toBe(true)

    await user.type(searchBox(), 'Giác')
    await user.click(await screen.findByRole('radio', { name: /Giác Minh/ }))
    expect((submit as HTMLButtonElement).disabled).toBe(true)

    await user.type(await screen.findByRole('textbox', { name: /Phương tiện/ }), 'Xe khách')
    expect((submit as HTMLButtonElement).disabled).toBe(false)
  })

  it('registers the picked member with the answers and closes', async () => {
    const { user, onClose } = renderModal()
    await user.type(searchBox(), 'Giác')
    await user.click(await screen.findByRole('radio', { name: /Giác Minh/ }))
    await user.type(await screen.findByRole('textbox', { name: /Phương tiện/ }), 'Xe khách')
    await user.click(screen.getByRole('button', { name: m.admin_retreat_registrations_proxy_submit() }))

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(mocks.repo.create).toHaveBeenCalledTimes(1)
    expect(mocks.repo.create).toHaveBeenCalledWith({
      retreatId: 'r1',
      memberId: 'm1',
      extraAnswers: { note: 'Xe khách' },
    })
  })

  it('shows the duplicate message and stays open when the member is already registered', async () => {
    mocks.repo.create.mockRejectedValue(new DomainError('ALREADY_EXISTS', 'duplicate'))
    const { user, onClose } = renderModal()
    await user.type(searchBox(), 'Giác')
    await user.click(await screen.findByRole('radio', { name: /Giác Minh/ }))
    await user.type(await screen.findByRole('textbox', { name: /Phương tiện/ }), 'Xe khách')
    await user.click(screen.getByRole('button', { name: m.admin_retreat_registrations_proxy_submit() }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(m.retreat_review_error_duplicate())
    expect(onClose).not.toHaveBeenCalled()
    expect((searchBox() as HTMLInputElement).value).toBe('Giác')
  })
})
