import { Checkbox, Group, Select, TextInput } from '@mantine/core'
import { useDebouncedCallback } from '@mantine/hooks'
import { useState } from 'react'
import { m } from '#/paraglide/messages'
import type { RegistrationReviewStatus } from '#/repositories/retreatRegistrationRepo'
import type { RegistrationFilterState } from './registrationFilters'
import { registrationStatusLabel } from './registrationLabels'

const SEARCH_DEBOUNCE_MS = 300

const STATUS_OPTIONS = (['pending', 'approved', 'rejected'] as const).map((status) => ({
  value: status,
  label: registrationStatusLabel(status),
}))

export type RegistrationFiltersProps = {
  filters: Pick<RegistrationFilterState, 'q' | 'orgUnitId' | 'status' | 'warningsOnly'>
  onChange: (patch: Partial<RegistrationFilterState>) => void
  /** Hệ phái viewers only: a giáo đoàn admin is scoped by the Worker, so no control. */
  orgUnitOptions: { value: string; label: string }[] | null
}

export function RegistrationFilters({ filters, onChange, orgUnitOptions }: RegistrationFiltersProps) {
  // The text is local so typing does not re-render the table; the query follows after a pause.
  const [text, setText] = useState(filters.q)
  const applySearch = useDebouncedCallback((q: string) => onChange({ q }), SEARCH_DEBOUNCE_MS)

  return (
    <Group gap="sm" align="center" wrap="wrap">
      <TextInput
        w={260}
        value={text}
        placeholder={m.retreat_review_filter_search_placeholder()}
        aria-label={m.retreat_review_filter_search_placeholder()}
        onChange={(event) => {
          const value = event.currentTarget.value
          setText(value)
          applySearch(value)
        }}
      />
      {orgUnitOptions && (
        <Select
          w={180}
          clearable
          data={orgUnitOptions}
          value={filters.orgUnitId}
          placeholder={m.retreat_review_filter_all_org_units()}
          aria-label={m.retreat_review_col_org_unit()}
          onChange={(orgUnitId) => onChange({ orgUnitId })}
        />
      )}
      <Select
        w={170}
        clearable
        data={STATUS_OPTIONS}
        value={filters.status}
        placeholder={m.retreat_review_filter_all_statuses()}
        aria-label={m.admin_retreat_registrations_col_status()}
        onChange={(status) => onChange({ status: status as RegistrationReviewStatus | null })}
      />
      <Checkbox
        label={m.retreat_review_filter_warnings_only()}
        checked={filters.warningsOnly}
        onChange={(event) => onChange({ warningsOnly: event.currentTarget.checked })}
      />
    </Group>
  )
}
