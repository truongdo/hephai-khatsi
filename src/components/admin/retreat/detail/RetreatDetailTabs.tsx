import { Group } from '@mantine/core'
import { ButtonLink } from '#/components/routing/MantineRouterLinks'
import { m } from '#/paraglide/messages'
import type { RetreatDetailTabKey } from './retreatDetailTabs'

const LINK_PROPS = {
  variant: 'subtle',
  color: 'gray',
  activeProps: { variant: 'light', color: 'teal' },
} as const

function TabLink({
  retreatId,
  tab,
}: {
  retreatId: string
  tab: RetreatDetailTabKey
}) {
  const params = { id: retreatId }
  switch (tab) {
    case 'registrations':
      return (
        <ButtonLink to="/admin/retreats/$id/registrations" params={params} {...LINK_PROPS}>
          {m.retreat_form_tab_registrations()}
        </ButtonLink>
      )
    case 'summary':
      return (
        <ButtonLink to="/admin/retreats/$id/summary" params={params} {...LINK_PROPS}>
          {m.retreat_form_tab_summary()}
        </ButtonLink>
      )
    case 'cards':
      return (
        <ButtonLink to="/admin/retreats/$id/cards" params={params} {...LINK_PROPS}>
          {m.retreat_form_tab_cards()}
        </ButtonLink>
      )
    case 'attendance':
      return (
        <ButtonLink to="/admin/retreats/$id/attendance" params={params} {...LINK_PROPS}>
          {m.retreat_form_tab_attendance()}
        </ButtonLink>
      )
    case 'finish':
      return (
        <ButtonLink to="/admin/retreats/$id/finish" params={params} {...LINK_PROPS}>
          {m.retreat_form_tab_finish()}
        </ButtonLink>
      )
  }
}

export function RetreatDetailTabs({
  retreatId,
  tabs,
}: {
  retreatId: string
  tabs: RetreatDetailTabKey[]
}) {
  return (
    <Group component="nav" gap="xs" wrap="wrap" aria-label={m.retreat_form_tabs_aria()}>
      {tabs.map((tab) => (
        <TabLink key={tab} retreatId={retreatId} tab={tab} />
      ))}
    </Group>
  )
}
