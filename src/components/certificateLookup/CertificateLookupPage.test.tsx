import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { m } from '#/paraglide/messages'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { theme } from '../../theme'
import { CertificateLookupPage } from './CertificateLookupPage'

const lookupMock = vi.hoisted(() => vi.fn())

vi.mock('#/repositories/retreatCertificateRepo', () => ({
  retreatCertificateRepo: { lookup: lookupMock },
}))

beforeAll(stubMantineBrowserApis)

beforeEach(() => {
  lookupMock.mockReset()
})
afterEach(cleanup)

function renderPage(number = 'KT-2026-hpf-0001') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MantineProvider theme={theme} defaultColorScheme="light">
        <CertificateLookupPage number={number} />
      </MantineProvider>
    </QueryClientProvider>,
  )
}

describe('CertificateLookupPage (AC41)', () => {
  it('shows the valid certificate without personal identifiers', async () => {
    lookupMock.mockResolvedValue({
      found: true,
      number: 'KT-2026-hpf-0001',
      danhXungPhapDanh: 'Đại đức Thích A',
      retreatName: 'Khóa tu mùa hè',
      dateRange: '01/08/2026 – 03/08/2026',
      issuer: 'Ban Thư ký Hệ phái',
    })
    renderPage()

    expect(await screen.findByText(m.retreat_certificate_lookup_valid())).toBeTruthy()
    expect(screen.getByText('KT-2026-hpf-0001')).toBeTruthy()
    expect(screen.getByText('Đại đức Thích A')).toBeTruthy()
    expect(screen.getByText('Khóa tu mùa hè')).toBeTruthy()
    expect(screen.getByText('01/08/2026 – 03/08/2026')).toBeTruthy()
    expect(screen.getByText('Ban Thư ký Hệ phái')).toBeTruthy()
    expect(lookupMock).toHaveBeenCalledWith({ number: 'KT-2026-hpf-0001' })
  })

  it('says so when the number is unknown', async () => {
    lookupMock.mockResolvedValue({ found: false })
    renderPage('nope')

    expect(await screen.findByText(m.retreat_certificate_lookup_not_found())).toBeTruthy()
    expect(screen.queryByText(m.retreat_certificate_lookup_valid())).toBeNull()
  })

  it('shows an error when the lookup fails', async () => {
    lookupMock.mockRejectedValue(new Error('boom'))
    renderPage()

    expect(await screen.findByText(m.retreat_certificate_lookup_error())).toBeTruthy()
  })
})
