import { Select, SimpleGrid, Textarea, TextInput } from '@mantine/core'
import { memo } from 'react'
import { gmt7DateToIso, isoToGmt7Date } from '#/domain/gmt7Date'
import type { RetreatLoai, RetreatType } from '#/domain/retreat'
import type { EditableRetreatFieldGroup } from '#/domain/retreatLifecycle'
import { m } from '#/paraglide/messages'
import { retreatLoaiOptions, retreatTypeOptions } from '../retreatLabels'
import { RetreatFormSection } from './RetreatFormSection'
import type { RetreatFormErrors, SetRetreatFormDraft } from './retreatFormDraft'

export type OrgUnitOption = { value: string; label: string }

const LOAI_OPTIONS = retreatLoaiOptions()
const TYPE_OPTIONS = retreatTypeOptions()

export const RetreatGeneralSection = memo(function RetreatGeneralSection({
  mode,
  editable,
  isHePhaiScoped,
  type,
  orgUnitId,
  orgUnitOptions,
  loai,
  name,
  thoiGianBatDau,
  thoiGianKetThuc,
  diaDiem,
  noiDung,
  setDraft,
  errors,
}: {
  mode: 'create' | 'edit'
  editable: EditableRetreatFieldGroup
  isHePhaiScoped: boolean
  type: RetreatType
  orgUnitId: string | null
  orgUnitOptions: OrgUnitOption[]
  loai: RetreatLoai
  name: string
  thoiGianBatDau: string
  thoiGianKetThuc: string
  diaDiem: string
  noiDung: string
  setDraft: SetRetreatFormDraft
  errors: RetreatFormErrors
}) {
  // After finalize only địa điểm and nội dung stay editable; type and org unit
  // never change once the retreat exists.
  const coreDisabled = editable !== 'all'
  const looseDisabled = editable === 'none'
  const scopeDisabled = coreDisabled || mode === 'edit'

  return (
    <RetreatFormSection title={m.retreat_form_section_general()}>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        {isHePhaiScoped && (
          <Select
            label={m.retreat_form_type_label()}
            data={TYPE_OPTIONS}
            value={type}
            onChange={(value) => {
              if (value !== 'he_phai' && value !== 'giao_doan') return
              setDraft((current) => ({
                ...current,
                type: value,
                orgUnitId: null,
                participatingOrgUnitIds: 'all',
              }))
            }}
            allowDeselect={false}
            required
            error={errors.type}
            disabled={scopeDisabled}
          />
        )}
        {type === 'giao_doan' && (
          <Select
            label={m.admin_retreats_form_org_unit()}
            data={orgUnitOptions}
            value={orgUnitId}
            onChange={(value) =>
              setDraft((current) => ({ ...current, orgUnitId: value }))
            }
            searchable
            required
            error={errors.orgUnitId}
            disabled={scopeDisabled || !isHePhaiScoped}
          />
        )}
        <Select
          label={m.retreat_form_loai_label()}
          data={LOAI_OPTIONS}
          value={loai}
          onChange={(value) => {
            const next = LOAI_OPTIONS.find((option) => option.value === value)
            if (!next) return
            setDraft((current) => ({ ...current, loai: next.value }))
          }}
          allowDeselect={false}
          required
          error={errors.loai}
          disabled={coreDisabled}
        />
      </SimpleGrid>
      <TextInput
        label={m.admin_retreats_form_name()}
        value={name}
        onChange={(event) => {
          const value = event.currentTarget.value
          setDraft((current) => ({ ...current, name: value }))
        }}
        required
        error={errors.name}
        disabled={coreDisabled}
      />
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <TextInput
          label={m.admin_retreats_form_thoi_gian_bat_dau()}
          type="date"
          value={isoToGmt7Date(thoiGianBatDau)}
          onChange={(event) => {
            const value = gmt7DateToIso(event.currentTarget.value, 'start')
            setDraft((current) => ({ ...current, thoiGianBatDau: value }))
          }}
          required
          error={errors.thoiGianBatDau}
          disabled={coreDisabled}
        />
        <TextInput
          label={m.admin_retreats_form_thoi_gian_ket_thuc()}
          type="date"
          value={isoToGmt7Date(thoiGianKetThuc)}
          onChange={(event) => {
            const value = gmt7DateToIso(event.currentTarget.value, 'end')
            setDraft((current) => ({ ...current, thoiGianKetThuc: value }))
          }}
          required
          error={errors.thoiGianKetThuc}
          disabled={coreDisabled}
        />
      </SimpleGrid>
      <TextInput
        label={m.admin_retreats_form_dia_diem()}
        value={diaDiem}
        onChange={(event) => {
          const value = event.currentTarget.value
          setDraft((current) => ({ ...current, diaDiem: value }))
        }}
        required
        error={errors.diaDiem}
        disabled={looseDisabled}
      />
      <Textarea
        label={m.admin_retreats_form_noi_dung()}
        value={noiDung}
        onChange={(event) => {
          const value = event.currentTarget.value
          setDraft((current) => ({ ...current, noiDung: value }))
        }}
        minRows={4}
        disabled={looseDisabled}
      />
    </RetreatFormSection>
  )
})
