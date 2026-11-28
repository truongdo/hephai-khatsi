import { createFileRoute } from '@tanstack/react-router'
import { Stack, Title } from '@mantine/core'
import { m } from '#/paraglide/messages'

export const Route = createFileRoute('/admin/retreats/$id/attendance')({
  component: RetreatAttendancePlaceholder,
})

function RetreatAttendancePlaceholder() {
  return (
    <Stack maw={480} mx="auto" p="xl" gap="sm">
      <Title order={3}>{m.retreat_placeholder_coming_soon()}</Title>
    </Stack>
  )
}
