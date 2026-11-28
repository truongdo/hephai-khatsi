import { MantineProvider } from '@mantine/core'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { RetreatExtraField } from '#/domain/retreat'
import { m } from '#/paraglide/messages'
import { theme } from '../../../../theme'
import { RetreatExtraFieldsSection } from './RetreatExtraFieldsSection'

const extraFields: RetreatExtraField[] = [
  { key: 'f1', label: 'Phương tiện', kind: 'single_choice', options: ['Xe', 'Tự túc'], required: true },
  { key: 'f2', label: 'Ngày đến', kind: 'date', required: false },
]

beforeAll(() => {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver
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

afterEach(() => cleanup())

function renderSection(answeredKeys: ReadonlySet<string>) {
  render(
    <MantineProvider theme={theme} defaultColorScheme="light">
      <RetreatExtraFieldsSection
        editable="all"
        extraFields={extraFields}
        answeredKeys={answeredKeys}
        setDraft={vi.fn()}
      />
    </MantineProvider>,
  )
  return screen.getAllByTestId('retreat-extra-field')
}

describe('RetreatExtraFieldsSection', () => {
  it('locks kind and removal of a question that already has answers (R5)', () => {
    const [answered, free] = renderSection(new Set(['f1']))
    expect(
      within(answered!).getByRole('combobox', { name: m.retreat_form_extra_field_kind() }),
    ).toBeDisabled()
    expect(
      within(answered!).getByRole('button', { name: m.retreat_form_remove() }),
    ).toBeDisabled()
    // label, required flag and options stay editable
    expect(within(answered!).getByDisplayValue('Phương tiện')).toBeEnabled()
    expect(within(answered!).getByText('Xe')).toBeTruthy()

    expect(
      within(free!).getByRole('combobox', { name: m.retreat_form_extra_field_kind() }),
    ).toBeEnabled()
    expect(within(free!).getByRole('button', { name: m.retreat_form_remove() })).toBeEnabled()
  })

  it('lets every question be changed when none has answers', () => {
    const rows = renderSection(new Set())
    for (const row of rows) {
      expect(
        within(row).getByRole('combobox', { name: m.retreat_form_extra_field_kind() }),
      ).toBeEnabled()
    }
  })
})
