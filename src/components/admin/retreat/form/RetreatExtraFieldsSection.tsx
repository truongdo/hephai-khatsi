import {
  Button,
  Checkbox,
  Group,
  Select,
  Stack,
  TagsInput,
  Text,
  TextInput,
} from '@mantine/core'
import { memo } from 'react'
import type { RetreatExtraField, RetreatExtraFieldKind } from '#/domain/retreat'
import { generateExtraFieldKey } from '#/domain/retreatFormValidation'
import type { EditableRetreatFieldGroup } from '#/domain/retreatLifecycle'
import { m } from '#/paraglide/messages'
import { RetreatFormSection } from './RetreatFormSection'
import type { SetRetreatFormDraft } from './retreatFormDraft'

const KIND_OPTIONS: { value: RetreatExtraFieldKind; label: string }[] = [
  { value: 'short_text', label: m.retreat_form_extra_field_kind_short_text() },
  { value: 'paragraph', label: m.retreat_form_extra_field_kind_paragraph() },
  { value: 'number', label: m.retreat_form_extra_field_kind_number() },
  { value: 'date', label: m.retreat_form_extra_field_kind_date() },
  { value: 'boolean', label: m.retreat_form_extra_field_kind_boolean() },
  { value: 'single_choice', label: m.retreat_form_extra_field_kind_single_choice() },
]

export const NO_ANSWERED_KEYS: ReadonlySet<string> = new Set()

export const RetreatExtraFieldsSection = memo(function RetreatExtraFieldsSection({
  editable,
  extraFields,
  answeredKeys,
  setDraft,
  error,
}: {
  editable: EditableRetreatFieldGroup
  extraFields: RetreatExtraField[]
  /** Keys that already have registration answers: kind and removal are locked (R5). */
  answeredKeys: ReadonlySet<string>
  setDraft: SetRetreatFormDraft
  error?: string
}) {
  const disabled = editable !== 'all'

  const patchField = (key: string, patch: Partial<RetreatExtraField>) =>
    setDraft((current) => ({
      ...current,
      extraFields: current.extraFields.map((field) =>
        field.key === key ? { ...field, ...patch } : field,
      ),
    }))

  const addField = () =>
    setDraft((current) => ({
      ...current,
      extraFields: [
        ...current.extraFields,
        {
          key: generateExtraFieldKey(current.extraFields),
          label: '',
          kind: 'short_text',
          required: false,
        },
      ],
    }))

  const removeField = (key: string) =>
    setDraft((current) => ({
      ...current,
      extraFields: current.extraFields.filter((field) => field.key !== key),
    }))

  return (
    <RetreatFormSection title={m.retreat_form_section_extra_fields()}>
      {extraFields.map((field) => {
        const locked = answeredKeys.has(field.key)
        return (
          <Stack key={field.key} gap="xs" data-testid="retreat-extra-field">
            <Group align="flex-end" wrap="wrap">
              <TextInput
                label={m.admin_retreats_form_extra_field_label()}
                value={field.label}
                onChange={(event) =>
                  patchField(field.key, { label: event.currentTarget.value })
                }
                style={{ flex: 1, minWidth: 220 }}
                error={error && !field.label.trim() ? true : undefined}
                disabled={disabled}
              />
              <Select
                label={m.retreat_form_extra_field_kind()}
                data={KIND_OPTIONS}
                value={field.kind}
                onChange={(value) => {
                  const next = KIND_OPTIONS.find((option) => option.value === value)
                  if (!next) return
                  patchField(field.key, {
                    kind: next.value,
                    options: next.value === 'single_choice' ? (field.options ?? []) : undefined,
                  })
                }}
                allowDeselect={false}
                w={170}
                disabled={disabled || locked}
              />
              <Checkbox
                label={m.admin_retreats_form_extra_field_required()}
                checked={field.required}
                onChange={(event) =>
                  patchField(field.key, { required: event.currentTarget.checked })
                }
                disabled={disabled}
                pb={8}
              />
              <Button
                variant="subtle"
                color="red"
                onClick={() => removeField(field.key)}
                disabled={disabled || locked}
              >
                {m.retreat_form_remove()}
              </Button>
            </Group>
            {field.kind === 'single_choice' && (
              <TagsInput
                label={m.retreat_form_extra_field_options()}
                value={field.options ?? []}
                onChange={(options) => patchField(field.key, { options })}
                disabled={disabled}
              />
            )}
          </Stack>
        )
      })}
      {error && (
        <Text c="red" size="sm" role="alert" data-field-error="true">
          {error}
        </Text>
      )}
      <Group>
        <Button variant="light" onClick={addField} disabled={disabled}>
          {m.admin_retreats_form_extra_fields_add()}
        </Button>
      </Group>
    </RetreatFormSection>
  )
})
