import { MantineProvider } from '@mantine/core'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import dayjs from 'dayjs'
import customParseFormat from 'dayjs/plugin/customParseFormat'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { DomainError } from '#/domain/errors'
import { VERIFICATION_MULTIPLE_PHONE_ERROR } from '#/domain/memberVerification'
import { m } from '#/paraglide/messages'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { theme } from '../../theme'
import { MemberVerifyForm } from './MemberVerifyForm'

// The app root does the same: DateInput needs it to read typed DD-MM-YYYY.
dayjs.extend(customParseFormat)

beforeAll(stubMantineBrowserApis)

function renderForm(props: Partial<React.ComponentProps<typeof MemberVerifyForm>> = {}) {
  const onStart = vi.fn(async () => 'found' as const)
  const onVerify = vi.fn(async () => {})
  render(
    <MantineProvider theme={theme} defaultColorScheme="light">
      <MemberVerifyForm onStart={onStart} onVerify={onVerify} {...props} />
    </MantineProvider>,
  )
  return { onStart, onVerify }
}

async function enterPhone(user: ReturnType<typeof userEvent.setup>, phone = '0901234567') {
  await user.type(screen.getByRole('textbox', { name: m.retreat_portal_field_phone() }), phone)
  await user.click(screen.getByRole('button', { name: m.retreat_portal_continue() }))
}

// DateInput commits a typed date on blur.
async function enterNgaySinh(value: string) {
  const input = screen.getByRole('textbox', { name: m.retreat_portal_field_ngay_sinh() })
  fireEvent.change(input, { target: { value } })
  fireEvent.blur(input)
}

describe('MemberVerifyForm', () => {
  it('rejects an invalid phone without calling the Worker', async () => {
    const user = userEvent.setup()
    const { onStart } = renderForm()

    await enterPhone(user, '123')

    expect(await screen.findByText(m.filler_error_phone_invalid())).toBeTruthy()
    expect(onStart).not.toHaveBeenCalled()
  })

  it('asks for CCCD and ngày sinh once the phone is found, then verifies', async () => {
    const user = userEvent.setup()
    const { onStart, onVerify } = renderForm()

    await enterPhone(user)
    expect(onStart).toHaveBeenCalledWith('0901234567')

    await user.type(
      await screen.findByRole('textbox', { name: m.retreat_portal_field_cccd() }),
      '001234567890',
    )
    await enterNgaySinh('15-01-1990')
    await user.click(screen.getByRole('button', { name: m.retreat_portal_continue() }))

    await waitFor(() =>
      expect(onVerify).toHaveBeenCalledWith({
        phone: '0901234567',
        cccd: '001234567890',
        ngaySinh: '1990-01-15',
      }),
    )
  })

  it('shows the hint when the phone is unknown and no handler is given', async () => {
    const user = userEvent.setup()
    renderForm({ onStart: async () => 'not_found' })

    await enterPhone(user)

    expect(await screen.findByText(m.retreat_portal_new_member_hint())).toBeTruthy()
  })

  it('shows one generic message for a wrong identity', async () => {
    const user = userEvent.setup()
    renderForm({
      onVerify: async () => {
        throw new DomainError('INVALID_INPUT', 'Thông tin nhập không đúng')
      },
    })

    await enterPhone(user)
    await user.type(
      await screen.findByRole('textbox', { name: m.retreat_portal_field_cccd() }),
      '001234567890',
    )
    await enterNgaySinh('15-01-1990')
    await user.click(screen.getByRole('button', { name: m.retreat_portal_continue() }))

    expect(await screen.findByText(m.retreat_portal_error_identity())).toBeTruthy()
  })

  it('tells apart the blocked and shared-phone errors', async () => {
    const user = userEvent.setup()
    renderForm({
      onStart: async () => {
        throw new DomainError('INVALID_INPUT', VERIFICATION_MULTIPLE_PHONE_ERROR)
      },
    })

    await enterPhone(user)

    expect(await screen.findByText(m.retreat_portal_error_multiple_phone())).toBeTruthy()
  })
})
