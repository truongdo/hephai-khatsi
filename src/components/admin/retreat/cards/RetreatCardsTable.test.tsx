import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { RetreatCardAttendee } from '#/domain/retreatCard'
import { m } from '#/paraglide/messages'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { theme } from '../../../../theme'
import { RetreatCardsTable } from './RetreatCardsTable'

beforeAll(stubMantineBrowserApis)

const item: RetreatCardAttendee = {
  registrationId: 'reg-1',
  orgUnitId: 'gd-i',
  orgUnitName: 'Giáo đoàn I',
  room: 'P.9',
  qrToken: 'c'.repeat(64),
  version: 1,
  member: {
    id: 'm1',
    phapDanh: 'Tinh Tue',
    theDanh: 'Nguyen A',
    sanghaType: 'tang',
    giaoPhamHePhaiRank: 'ty_kheo',
    photoPath: null,
  },
}

describe('RetreatCardsTable', () => {
  it('lists attendees and fires preview / reissue / withdraw', async () => {
    const user = userEvent.setup()
    const onPreview = vi.fn()
    const onReissue = vi.fn()
    const onWithdraw = vi.fn()
    const onToggle = vi.fn()

    render(
      <MantineProvider theme={theme} defaultColorScheme="light">
        <RetreatCardsTable
          items={[item]}
          selectedIds={new Set()}
          onToggle={onToggle}
          onToggleAll={vi.fn()}
          onPreview={onPreview}
          onReissue={onReissue}
          onWithdraw={onWithdraw}
        />
      </MantineProvider>,
    )

    expect(screen.getByText(/Tinh Tue/)).toBeTruthy()
    expect(screen.getByText('P.9')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: m.retreat_card_preview() }))
    await user.click(screen.getByRole('button', { name: m.retreat_card_reissue() }))
    await user.click(screen.getByRole('button', { name: m.retreat_card_withdraw() }))

    expect(onPreview).toHaveBeenCalledWith(item)
    expect(onReissue).toHaveBeenCalledWith(item)
    expect(onWithdraw).toHaveBeenCalledWith(item)
  })
})
