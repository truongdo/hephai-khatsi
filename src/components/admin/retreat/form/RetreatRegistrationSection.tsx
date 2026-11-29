import { Group, MultiSelect, Radio, SimpleGrid, TextInput } from '@mantine/core'
import { memo } from 'react'
import { gmt7DateToIso, isoToGmt7Date } from '#/domain/gmt7Date'
import type { QuyenDangKy, RetreatType } from '#/domain/retreat'
import type { EditableRetreatFieldGroup } from '#/domain/retreatLifecycle'
import { m } from '#/paraglide/messages'
import type { OrgUnitOption } from './RetreatGeneralSection'
import { RetreatFormSection } from './RetreatFormSection'
import type { RetreatFormErrors, SetRetreatFormDraft } from './retreatFormDraft'

const QUYEN_DANG_KY_OPTIONS: { value: QuyenDangKy; label: string }[] = [
  { value: 'tu_dang_ky', label: m.admin_retreats_quyen_dang_ky_tu_dang_ky() },
  { value: 'proxy_only', label: m.admin_retreats_quyen_dang_ky_proxy_only() },
  { value: 'both', label: m.admin_retreats_quyen_dang_ky_both() },
]

export const RetreatRegistrationSection = memo(function RetreatRegistrationSection({
  editable,
  type,
  dangKyMoTu,
  dangKyDongLuc,
  quyenDangKy,
  participatingOrgUnitIds,
  orgUnitOptions,
  setDraft,
  errors,
}: {
  editable: EditableRetreatFieldGroup
  type: RetreatType
  dangKyMoTu: string
  dangKyDongLuc: string
  quyenDangKy: QuyenDangKy
  participatingOrgUnitIds: 'all' | string[]
  orgUnitOptions: OrgUnitOption[]
  setDraft: SetRetreatFormDraft
  errors: RetreatFormErrors
}) {
  const disabled = editable !== 'all'

  return (
    <RetreatFormSection title={m.retreat_form_section_registration()}>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <TextInput
          label={m.admin_retreats_form_dang_ky_mo_tu()}
          type="date"
          value={isoToGmt7Date(dangKyMoTu)}
          onChange={(event) => {
            const value = gmt7DateToIso(event.currentTarget.value, 'start')
            setDraft((current) => ({ ...current, dangKyMoTu: value }))
          }}
          required
          error={errors.dangKyMoTu}
          disabled={disabled}
        />
        <TextInput
          label={m.admin_retreats_form_dang_ky_dong_luc()}
          type="date"
          value={isoToGmt7Date(dangKyDongLuc)}
          onChange={(event) => {
            const value = gmt7DateToIso(event.currentTarget.value, 'end')
            setDraft((current) => ({ ...current, dangKyDongLuc: value }))
          }}
          required
          error={errors.dangKyDongLuc}
          disabled={disabled}
        />
      </SimpleGrid>
      <Radio.Group
        label={m.admin_retreats_form_quyen_dang_ky()}
        value={quyenDangKy}
        onChange={(value) => {
          const next = QUYEN_DANG_KY_OPTIONS.find((option) => option.value === value)
          if (next) setDraft((current) => ({ ...current, quyenDangKy: next.value }))
        }}
        required
        error={errors.quyenDangKy}
      >
        <Group mt="xs" gap="lg">
          {QUYEN_DANG_KY_OPTIONS.map((option) => (
            <Radio
              key={option.value}
              value={option.value}
              label={option.label}
              disabled={disabled}
            />
          ))}
        </Group>
      </Radio.Group>
      {type === 'he_phai' && (
        <Radio.Group
          label={m.retreat_form_participating_label()}
          value={participatingOrgUnitIds === 'all' ? 'all' : 'selected'}
          onChange={(value) =>
            setDraft((current) => ({
              ...current,
              participatingOrgUnitIds: value === 'all' ? 'all' : [],
            }))
          }
          error={errors.participatingOrgUnitIds}
        >
          <Group mt="xs" gap="lg">
            <Radio
              value="all"
              label={m.retreat_form_participating_all()}
              disabled={disabled}
            />
            <Radio
              value="selected"
              label={m.retreat_form_participating_selected()}
              disabled={disabled}
            />
          </Group>
        </Radio.Group>
      )}
      {type === 'he_phai' && participatingOrgUnitIds !== 'all' && (
        <MultiSelect
          aria-label={m.retreat_form_participating_selected()}
          data={orgUnitOptions}
          value={participatingOrgUnitIds}
          onChange={(value) =>
            setDraft((current) => ({ ...current, participatingOrgUnitIds: value }))
          }
          searchable
          disabled={disabled}
        />
      )}
    </RetreatFormSection>
  )
})
