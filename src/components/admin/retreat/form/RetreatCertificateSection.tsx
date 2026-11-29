import { Checkbox, FileInput, Image, NumberInput, SimpleGrid, Stack, TextInput } from '@mantine/core'
import { useMutation } from '@tanstack/react-query'
import { memo } from 'react'
import { getMemberPhotoDownloadUrl } from '#/components/filler/memberPhotoUrl'
import type { RetreatCertificate } from '#/domain/retreat'
import type { RetreatAssetKind } from '#/domain/recordFiles'
import type { EditableRetreatFieldGroup } from '#/domain/retreatLifecycle'
import { m } from '#/paraglide/messages'
import { uploadRetreatCertificateAsset } from '#/use-cases/uploadRetreatCertificateAsset'
import { RetreatFormSection } from './RetreatFormSection'
import type { SetRetreatFormDraft } from './retreatFormDraft'

function CertificateImageField({
  label,
  asset,
  path,
  retreatId,
  disabled,
  onUploaded,
}: {
  label: string
  asset: RetreatAssetKind
  path: string | null
  /** Null while the retreat is not saved yet: uploads need an id. */
  retreatId: string | null
  disabled: boolean
  onUploaded: (path: string) => void
}) {
  const upload = useMutation({
    mutationFn: (file: File) => {
      if (!retreatId) throw new Error('Retreat not saved')
      return uploadRetreatCertificateAsset({ retreatId, asset, file })
    },
    onSuccess: onUploaded,
  })

  return (
    <Stack gap="xs">
      <FileInput
        label={label}
        accept="image/jpeg,image/png"
        value={null}
        onChange={(file) => {
          if (file) upload.mutate(file)
        }}
        disabled={disabled || !retreatId || upload.isPending}
        placeholder={upload.isPending ? m.retreat_certificate_uploading() : undefined}
        error={upload.isError ? m.retreat_certificate_upload_error() : undefined}
      />
      {path ? (
        <Image
          src={getMemberPhotoDownloadUrl(path)}
          alt={m.retreat_certificate_preview()}
          h={80}
          w="auto"
          fit="contain"
          style={{ alignSelf: 'flex-start' }}
        />
      ) : null}
    </Stack>
  )
}

export const RetreatCertificateSection = memo(function RetreatCertificateSection({
  editable,
  enabled,
  minRatePct,
  signerName,
  signatureImagePath,
  sealImagePath,
  retreatId,
  setDraft,
  error,
}: {
  editable: EditableRetreatFieldGroup
  enabled: boolean
  minRatePct: number
  signerName: string
  signatureImagePath: string | null
  sealImagePath: string | null
  retreatId: string | null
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
        <CertificateImageField
          label={m.retreat_form_certificate_signature_image()}
          asset="signature"
          path={signatureImagePath}
          retreatId={retreatId}
          disabled={disabled || !enabled}
          onUploaded={(path) => patchCertificate({ signatureImagePath: path })}
        />
        <CertificateImageField
          label={m.retreat_form_certificate_seal_image()}
          asset="seal"
          path={sealImagePath}
          retreatId={retreatId}
          disabled={disabled || !enabled}
          onUploaded={(path) => patchCertificate({ sealImagePath: path })}
        />
      </SimpleGrid>
    </RetreatFormSection>
  )
})
