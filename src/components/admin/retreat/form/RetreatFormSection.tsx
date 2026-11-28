import { Paper, Stack, Title } from '@mantine/core'
import type { ReactNode } from 'react'

export function RetreatFormSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <Paper withBorder p={{ base: 'md', sm: 'lg' }} radius="md" component="section">
      <Stack gap="md">
        <Title order={3}>{title}</Title>
        {children}
      </Stack>
    </Paper>
  )
}
