import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Member } from '#/domain/types'
import { m } from '#/paraglide/messages'
import { stubMantineBrowserApis } from '#/test/mantineEnv'
import { MemberRegistrationSummary } from './MemberRegistrationSummary'

beforeAll(stubMantineBrowserApis)

describe('MemberRegistrationSummary', () => {
  it('shows the giáo phẩm label, not the stored rank code', () => {
    const member = {
      id: 'm1',
      sanghaType: 'tang',
      phapDanh: 'Tinh Tue',
      theDanh: 'Nguyen Van A',
      giaoPhamHePhai: { rank: 'sa_di' },
    } as Member

    render(
      <MantineProvider>
        <MemberRegistrationSummary member={member} />
      </MantineProvider>,
    )

    expect(screen.getByText(m.filler_rank_sa_di())).toBeInTheDocument()
    expect(screen.queryByText('sa_di')).not.toBeInTheDocument()
  })
})
