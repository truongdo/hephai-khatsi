import { Checkbox, FileInput, NumberInput, SimpleGrid, TextInput } from '@mantine/core'
import { memo } from 'react'
import type { RetreatCertificate } from '#/domain/retreat'
import type { EditableRetreatFieldGroup } from '#/domain/retreatLifecycle'
import { m } from '#/paraglide/messages'
import { RetreatFormSection } from './RetreatFormSection'
import type { SetRetreatFormDraft } from './retreatFormDraft'

export const RetreatCertificateSection = memo(function RetreatCertificateSection({
  editable,
  enabled,
  minRatePct,
  signerName,
  setDraft,
  error,
}: {
  editable: EditableRetreatFieldGroup
  enabled: boolean
  minRatePct: number
  signerName: string
  setDraft: SetRetreatFormDraft
  error?: string
}) {
  const disabled = editable === 'none'
  const patchCertificate = (patch: Partial<RetreatCertificate>) =>
    setDraft((current) => ({
      ...current,
      certificate: { ...current.certificate, ...patch },
    }))

  return (
    <RetreatFormSection title={m.retreat_form_section_certificate()}>
      <Checkbox
        label={m.retreat_form_certificate_enabled()}
        checked={enabled}
        onChange={(event) => patchCertificate({ enabled: event.currentTarget.checked })}
        error={error}
        disabled={disabled}
      />
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <NumberInput
          label={m.retreat_form_certificate_min_rate()}
          value={minRatePct}
          onChange={(value) =>
            patchCertificate({ minRatePct: typeof value === 'number' ? value : 0 })
          }
          min={0}
          max={100}
          allowDecimal={false}
          disabled={disabled || !enabled}
        />
        <TextInput
          label={m.retreat_form_certificate_signer()}
          value={signerName}
          onChange={(event) => patchCertificate({ signerName: event.currentTarget.value })}
          disabled={disabled || !enabled}
        />
        {/* Image upload arrives with the certificate phase; keep the slots visible. */}
        <FileInput
          label={m.retreat_form_certificate_signature_image()}
          placeholder={m.retreat_form_certificate_image_soon()}
          disabled
        />
        <FileInput
          label={m.retreat_form_certificate_seal_image()}
          placeholder={m.retreat_form_certificate_image_soon()}
          disabled
        />
      </SimpleGrid>
    </RetreatFormSection>
  )
})
