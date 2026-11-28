import { NumberInput, Select, SimpleGrid, TextInput } from '@mantine/core'
import { memo } from 'react'
import type { RetreatDoiTuong, RetreatMinGiaoPham } from '#/domain/retreat'
import type { EditableRetreatFieldGroup } from '#/domain/retreatLifecycle'
import { m } from '#/paraglide/messages'
import { RetreatFormSection } from './RetreatFormSection'
import type { SetRetreatFormDraft } from './retreatFormDraft'

const GIOI_BO_OPTIONS: { value: RetreatDoiTuong['gioiBo']; label: string }[] = [
  { value: 'both', label: m.retreat_form_doi_tuong_gioi_bo_both() },
  { value: 'tang', label: m.retreat_form_doi_tuong_gioi_bo_tang() },
  { value: 'ni', label: m.retreat_form_doi_tuong_gioi_bo_ni() },
]

const NO_GIAO_PHAM = 'none'

const GIAO_PHAM_OPTIONS: { value: RetreatMinGiaoPham | typeof NO_GIAO_PHAM; label: string }[] = [
  { value: NO_GIAO_PHAM, label: m.retreat_form_doi_tuong_min_giao_pham_none() },
  { value: 'sa_di', label: m.retreat_form_doi_tuong_min_giao_pham_sa_di() },
  { value: 'ty_kheo', label: m.retreat_form_doi_tuong_min_giao_pham_ty_kheo() },
  { value: 'dai_duc', label: m.retreat_form_doi_tuong_min_giao_pham_dai_duc() },
  { value: 'thuong_toa', label: m.retreat_form_doi_tuong_min_giao_pham_thuong_toa() },
]

export const RetreatDoiTuongSection = memo(function RetreatDoiTuongSection({
  editable,
  gioiBo,
  minGiaoPham,
  minHaLap,
  ghiChu,
  setDraft,
}: {
  editable: EditableRetreatFieldGroup
  gioiBo: RetreatDoiTuong['gioiBo']
  minGiaoPham: RetreatMinGiaoPham | null
  minHaLap: number | null
  ghiChu: string
  setDraft: SetRetreatFormDraft
}) {
  const disabled = editable !== 'all'
  const patchDoiTuong = (patch: Partial<RetreatDoiTuong>) =>
    setDraft((current) => ({
      ...current,
      doiTuong: { ...current.doiTuong, ...patch },
    }))

  return (
    <RetreatFormSection title={m.retreat_form_section_doi_tuong()}>
      <SimpleGrid cols={{ base: 1, sm: 3 }}>
        <Select
          label={m.retreat_form_doi_tuong_gioi_bo()}
          data={GIOI_BO_OPTIONS}
          value={gioiBo}
          onChange={(value) => {
            const next = GIOI_BO_OPTIONS.find((option) => option.value === value)
            if (next) patchDoiTuong({ gioiBo: next.value })
          }}
          allowDeselect={false}
          disabled={disabled}
        />
        <Select
          label={m.retreat_form_doi_tuong_min_giao_pham()}
          data={GIAO_PHAM_OPTIONS}
          value={minGiaoPham ?? NO_GIAO_PHAM}
          onChange={(value) => {
            const next = GIAO_PHAM_OPTIONS.find((option) => option.value === value)
            if (!next) return
            patchDoiTuong({
              minGiaoPham: next.value === NO_GIAO_PHAM ? null : next.value,
            })
          }}
          allowDeselect={false}
          disabled={disabled}
        />
        <NumberInput
          label={m.retreat_form_doi_tuong_min_ha_lap()}
          value={minHaLap ?? ''}
          onChange={(value) =>
            patchDoiTuong({ minHaLap: typeof value === 'number' ? value : null })
          }
          min={0}
          allowDecimal={false}
          allowNegative={false}
          disabled={disabled}
        />
      </SimpleGrid>
      <TextInput
        label={m.retreat_form_doi_tuong_ghi_chu()}
        value={ghiChu}
        onChange={(event) => patchDoiTuong({ ghiChu: event.currentTarget.value })}
        disabled={disabled}
      />
    </RetreatFormSection>
  )
})
