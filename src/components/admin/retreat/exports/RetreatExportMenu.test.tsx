import { MantineProvider } from '@mantine/core'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { m } from '#/paraglide/messages'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { theme } from '../../../../theme'
import { RetreatExportMenu } from './RetreatExportMenu'

const mocks = vi.hoisted(() => ({ exportRetreatExcel: vi.fn() }))

vi.mock('#/use-cases/exportRetreatExcel', () => ({ exportRetreatExcel: mocks.exportRetreatExcel }))

beforeAll(stubMantineBrowserApis)

beforeEach(() => {
  mocks.exportRetreatExcel.mockReset()
  mocks.exportRetreatExcel.mockResolvedValue(undefined)
})

function renderMenu(props: Partial<Parameters<typeof RetreatExportMenu>[0]> = {}) {
  return render(
    <MantineProvider theme={theme}>
      <RetreatExportMenu retreatId="r1" retreatType="giao_doan" isHePhaiScope={false} {...props} />
    </MantineProvider>,
  )
}

describe('RetreatExportMenu', () => {
  it('renders the trigger and opens the modal', async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(screen.getByRole('button', { name: m.retreat_export_btn() }))
    expect(await screen.findByText(m.retreat_export_kind_attendees())).toBeTruthy()
    expect(screen.getByText(m.retreat_export_kind_lodging())).toBeTruthy()
  })

  it('hides the by-org kind for a giáo đoàn retreat', async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(screen.getByRole('button', { name: m.retreat_export_btn() }))
    await screen.findByText(m.retreat_export_kind_attendees())
    expect(screen.queryByText(m.retreat_export_kind_by_org())).toBeNull()
  })

  it('shows the by-org kind for a hệ phái retreat in hệ phái scope', async () => {
    const user = userEvent.setup()
    renderMenu({ retreatType: 'he_phai', isHePhaiScope: true })
    await user.click(screen.getByRole('button', { name: m.retreat_export_btn() }))
    expect(await screen.findByText(m.retreat_export_kind_by_org())).toBeTruthy()
  })

  it('exports the chosen kind with the default scope', async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(screen.getByRole('button', { name: m.retreat_export_btn() }))
    await user.click(await screen.findByLabelText(m.retreat_export_kind_by_room()))
    await user.click(screen.getByRole('button', { name: m.retreat_export_download() }))
    await waitFor(() =>
      expect(mocks.exportRetreatExcel).toHaveBeenCalledWith({
        retreatId: 'r1',
        kind: 'by_room',
        scope: 'approved_or_official',
      }),
    )
  })

  it('shows an error when the export fails', async () => {
    mocks.exportRetreatExcel.mockRejectedValue(new Error('boom'))
    const user = userEvent.setup()
    renderMenu()
    await user.click(screen.getByRole('button', { name: m.retreat_export_btn() }))
    await user.click(await screen.findByRole('button', { name: m.retreat_export_download() }))
    expect(await screen.findByText(m.retreat_export_error_generic())).toBeTruthy()
  })
})
