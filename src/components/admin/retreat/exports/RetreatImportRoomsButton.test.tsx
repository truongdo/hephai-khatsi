import { MantineProvider } from '@mantine/core'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { m } from '#/paraglide/messages'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { theme } from '../../../../theme'
import { RetreatImportRoomsButton } from './RetreatImportRoomsButton'

const mocks = vi.hoisted(() => ({ importRetreatRooms: vi.fn() }))

vi.mock('#/use-cases/importRetreatRooms', () => ({ importRetreatRooms: mocks.importRetreatRooms }))

beforeAll(stubMantineBrowserApis)

beforeEach(() => {
  mocks.importRetreatRooms.mockReset()
})

function renderButton(onImported?: () => void) {
  return render(
    <MantineProvider theme={theme}>
      <RetreatImportRoomsButton retreatId="r1" onImported={onImported} />
    </MantineProvider>,
  )
}

describe('RetreatImportRoomsButton', () => {
  it('renders the button', () => {
    renderButton()
    expect(screen.getByRole('button', { name: m.retreat_export_import_rooms() })).toBeTruthy()
  })

  it('imports the chosen file and reports the result', async () => {
    mocks.importRetreatRooms.mockResolvedValue({ updated: [{ id: 'a' }, { id: 'b' }], errors: [] })
    const onImported = vi.fn()
    const user = userEvent.setup()
    renderButton(onImported)
    const file = new File([new Uint8Array([1, 2, 3])], 'rooms.xlsx')
    await user.upload(screen.getByTestId('retreat-import-rooms-input'), file)
    expect(await screen.findByText(m.retreat_export_import_success({ count: 2 }))).toBeTruthy()
    await waitFor(() => expect(onImported).toHaveBeenCalledTimes(1))
    expect(mocks.importRetreatRooms.mock.calls[0][0].retreatId).toBe('r1')
  })
})
