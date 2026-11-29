import { Accordion, Button, Loader, Stack, Text } from '@mantine/core'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import type { OrgUnit } from '#/domain/types'
import { m } from '#/paraglide/messages'
import { orgUnitsQuery } from '#/query/adminQueries'
import { retreatActionsQuery } from '#/query/retreatOrgListQueries'
import { formatGmt7DateTime } from '../retreatLabels'
import { retreatActionLabel } from './orgListLabels'

const PANEL = 'history'

// Module-level so Query keeps the result's identity while the org units are unchanged.
function toOrgUnitNames(units: OrgUnit[]): Record<string, string> {
  return Object.fromEntries(units.map((unit) => [unit.id, unit.name]))
}

function ActionsList({ retreatId }: { retreatId: string }) {
  const actions = useInfiniteQuery(retreatActionsQuery(retreatId))
  const orgUnitNames = useQuery({ ...orgUnitsQuery(), select: toOrgUnitNames })

  if (actions.isError) {
    return (
      <Stack gap="xs" align="flex-start">
        <QueryErrorAlert error={actions.error} />
        <Button variant="default" size="xs" loading={actions.isFetching} onClick={() => void actions.refetch()}>
          {m.retreat_review_retry()}
        </Button>
      </Stack>
    )
  }
  if (!actions.data) return <Loader size="sm" aria-label="loading" />
  if (actions.data.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        {m.retreat_orglist_history_empty()}
      </Text>
    )
  }

  return (
    <Stack gap="sm">
      {actions.data.map((action) => {
        const orgUnitName = action.orgUnitId ? orgUnitNames.data?.[action.orgUnitId] : undefined
        return (
          <Stack key={action.id} gap={2}>
            <Text size="sm" fw={600}>
              {[retreatActionLabel(action.action), orgUnitName].filter(Boolean).join(' · ')}
            </Text>
            <Text size="xs" c="dimmed">
              {[m.retreat_orglist_history_actor({ actor: action.actor }), formatGmt7DateTime(action.at)].join(
                ' · ',
              )}
            </Text>
            {action.note && <Text size="sm">{action.note}</Text>}
          </Stack>
        )
      })}
      {actions.hasNextPage && (
        <Button
          variant="default"
          size="xs"
          style={{ alignSelf: 'flex-start' }}
          loading={actions.isFetchingNextPage}
          onClick={() => void actions.fetchNextPage()}
        >
          {m.retreat_orglist_history_more()}
        </Button>
      )}
    </Stack>
  )
}

/** Lịch sử thao tác (AC24): collapsed, and loaded only when opened. */
export function RetreatActionsPanel({ retreatId }: { retreatId: string }) {
  const [value, setValue] = useState<string | null>(null)
  return (
    <Accordion variant="contained" value={value} onChange={setValue}>
      <Accordion.Item value={PANEL}>
        <Accordion.Control>{m.retreat_orglist_history_title()}</Accordion.Control>
        <Accordion.Panel>{value === PANEL && <ActionsList retreatId={retreatId} />}</Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  )
}
