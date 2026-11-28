import { NumberInput, Select, Stack, Textarea, TextInput } from '@mantine/core'
import { DateInput } from '@mantine/dates'
import type { RetreatExtraField } from '#/domain/retreat'
import { m } from '#/paraglide/messages'

export type RetreatExtraAnswers = Record<string, string | number | boolean>
export type RetreatExtraAnswer = RetreatExtraAnswers[string]

export type RetreatExtraAnswersFieldsProps = {
  fields: RetreatExtraField[]
  values: RetreatExtraAnswers
  /** `undefined` clears the answer. */
  onChange: (key: string, value: RetreatExtraAnswer | undefined) => void
}

function textValue(value: RetreatExtraAnswer | undefined): string {
  return typeof value === 'string' ? value : ''
}

function RetreatExtraAnswerField({
  field,
  value,
  onChange,
}: {
  field: RetreatExtraField
  value: RetreatExtraAnswer | undefined
  onChange: RetreatExtraAnswersFieldsProps['onChange']
}) {
  const common = { label: field.label, required: field.required, size: 'md' } as const

  switch (field.kind) {
    case 'short_text':
      return (
        <TextInput
          {...common}
          value={textValue(value)}
          onChange={(event) => onChange(field.key, event.currentTarget.value || undefined)}
        />
      )
    case 'paragraph':
      return (
        <Textarea
          {...common}
          rows={3}
          value={textValue(value)}
          onChange={(event) => onChange(field.key, event.currentTarget.value || undefined)}
        />
      )
    case 'number':
      return (
        <NumberInput
          {...common}
          value={typeof value === 'number' ? value : ''}
          onChange={(next) => onChange(field.key, typeof next === 'number' ? next : undefined)}
        />
      )
    case 'date':
      return (
        <DateInput
          {...common}
          valueFormat="DD-MM-YYYY"
          placeholder={m.filler_ph_date_dmy()}
          clearable
          value={textValue(value) || null}
          onChange={(next) => onChange(field.key, next ?? undefined)}
        />
      )
    case 'boolean':
      return (
        <Select
          {...common}
          data={[
            { value: 'true', label: m.retreat_portal_extra_boolean_yes() },
            { value: 'false', label: m.retreat_portal_extra_boolean_no() },
          ]}
          value={typeof value === 'boolean' ? String(value) : null}
          onChange={(next) => onChange(field.key, next === null ? undefined : next === 'true')}
        />
      )
    case 'single_choice':
      return (
        <Select
          {...common}
          data={field.options ?? []}
          value={textValue(value) || null}
          onChange={(next) => onChange(field.key, next ?? undefined)}
        />
      )
  }
}

/** One typed input per retreat extra field (the six `RetreatExtraFieldKind`s). */
export function RetreatExtraAnswersFields({
  fields,
  values,
  onChange,
}: RetreatExtraAnswersFieldsProps) {
  return (
    <Stack gap="md">
      {fields.map((field) => (
        <RetreatExtraAnswerField
          key={field.key}
          field={field}
          value={values[field.key]}
          onChange={onChange}
        />
      ))}
    </Stack>
  )
}
