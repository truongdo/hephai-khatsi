import { MantineProvider } from '@mantine/core'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { m } from '#/paraglide/messages'
import { theme } from '../../theme'
import { RetreatRegistrationEntry } from './RetreatRegistrationEntry'

beforeAll(() => {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver =
    ResizeObserverMock as unknown as typeof ResizeObserver

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  })
})

function renderEntry(
  props: Partial<React.ComponentProps<typeof RetreatRegistrationEntry>> = {},
) {
  const onStart = vi.fn(async () => 'found' as const)
  const onVerify = vi.fn(async () => {})
  const result = render(
    <MantineProvider theme={theme} defaultColorScheme="light">
      <RetreatRegistrationEntry
        retreatName="Khóa tu mùa hè"
        orgUnitName="Giáo đoàn I"
        onStart={onStart}
        onVerify={onVerify}
        {...props}
      />
    </MantineProvider>,
  )
  return { ...result, onStart, onVerify }
}

describe('RetreatRegistrationEntry', () => {
  it('renders retreat name, locked org, phone, and continue without sangha radios', () => {
    renderEntry()
    expect(
      screen.getByRole('heading', { name: m.registration_entry_title() }),
    ).toBeTruthy()
    expect(screen.getByText('Khóa tu mùa hè')).toBeTruthy()
    expect(screen.getByText('Giáo đoàn I')).toBeTruthy()
    expect(screen.queryByRole('radio', { name: m.filler_type_tang() })).toBeNull()
    expect(screen.queryByRole('radio', { name: m.filler_type_ni() })).toBeNull()
    expect(screen.getByRole('textbox', { name: m.retreat_portal_field_phone() })).toBeTruthy()
    expect(screen.getByRole('button', { name: m.retreat_portal_continue() })).toBeTruthy()
  })

  it('hides the org unit for hệ phái retreats', () => {
    renderEntry({ orgUnitName: undefined })
    expect(screen.queryByText(m.filler_org_label())).toBeNull()
  })

  it('looks the phone up and then asks for CCCD and ngày sinh', async () => {
    const user = userEvent.setup()
    const { onStart } = renderEntry()

    await user.type(
      screen.getByRole('textbox', { name: m.retreat_portal_field_phone() }),
      '0901234567',
    )
    await user.click(screen.getByRole('button', { name: m.retreat_portal_continue() }))

    expect(onStart).toHaveBeenCalledWith('0901234567')
    expect(await screen.findByRole('textbox', { name: m.retreat_portal_field_cccd() })).toBeTruthy()
  })

  it('hands an unknown phone to onNotFound', async () => {
    const user = userEvent.setup()
    const onNotFound = vi.fn()
    renderEntry({ onStart: async () => 'not_found', onNotFound })

    await user.type(
      screen.getByRole('textbox', { name: m.retreat_portal_field_phone() }),
      '0901234567',
    )
    await user.click(screen.getByRole('button', { name: m.retreat_portal_continue() }))

    await waitFor(() => expect(onNotFound).toHaveBeenCalledWith('0901234567'))
  })
})
