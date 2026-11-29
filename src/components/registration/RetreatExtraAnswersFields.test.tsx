import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { RetreatExtraField } from '#/domain/retreat'
import { m } from '#/paraglide/messages'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { theme } from '../../theme'
import { RetreatExtraAnswersFields } from './RetreatExtraAnswersFields'

beforeAll(stubMantineBrowserApis)

const fields: RetreatExtraField[] = [
  { key: 'note', label: 'Ghi chú', kind: 'short_text', required: true },
  { key: 'story', label: 'Chia sẻ', kind: 'paragraph', required: false },
  { key: 'people', label: 'Số người đi cùng', kind: 'number', required: false },
  { key: 'arrive', label: 'Ngày đến', kind: 'date', required: false },
  { key: 'veg', label: 'Ăn chay', kind: 'boolean', required: false },
  {
    key: 'room',
    label: 'Loại phòng',
    kind: 'single_choice',
    options: ['Phòng đơn', 'Phòng đôi'],
    required: false,
  },
]

function renderFields(values = {}) {
  const onChange = vi.fn()
  render(
    <MantineProvider theme={theme} defaultColorScheme="light">
      <RetreatExtraAnswersFields fields={fields} values={values} onChange={onChange} />
    </MantineProvider>,
  )
  return { onChange }
}

describe('RetreatExtraAnswersFields', () => {
  it('renders one input per kind', () => {
    renderFields()
    expect(screen.getByRole('textbox', { name: /Ghi chú/ })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Chia sẻ' })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Số người đi cùng' })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Ngày đến' })).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Ăn chay' })).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Loại phòng' })).toBeTruthy()
  })

  it('reports typed text and clears an emptied answer', async () => {
    const user = userEvent.setup()
    const { onChange } = renderFields({ note: 'a' })

    await user.type(screen.getByRole('textbox', { name: /Ghi chú/ }), 'b')
    expect(onChange).toHaveBeenLastCalledWith('note', 'ab')

    await user.clear(screen.getByRole('textbox', { name: /Ghi chú/ }))
    expect(onChange).toHaveBeenLastCalledWith('note', undefined)
  })

  it('reports numbers as numbers', async () => {
    const user = userEvent.setup()
    const { onChange } = renderFields()

    await user.type(screen.getByRole('textbox', { name: 'Số người đi cùng' }), '3')

    expect(onChange).toHaveBeenLastCalledWith('people', 3)
  })

  it('reports a yes/no choice as a boolean', async () => {
    const user = userEvent.setup()
    const { onChange } = renderFields()

    await user.click(screen.getByRole('combobox', { name: 'Ăn chay' }))
    await user.click(await screen.findByRole('option', { name: m.retreat_portal_extra_boolean_yes(), hidden: true }))

    expect(onChange).toHaveBeenLastCalledWith('veg', true)
  })

  it('reports the chosen option of a single choice', async () => {
    const user = userEvent.setup()
    const { onChange } = renderFields()

    await user.click(screen.getByRole('combobox', { name: 'Loại phòng' }))
    await user.click(await screen.findByRole('option', { name: 'Phòng đôi', hidden: true }))

    expect(onChange).toHaveBeenLastCalledWith('room', 'Phòng đôi')
  })
})
