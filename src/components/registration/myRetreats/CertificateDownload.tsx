import { Alert, Button, Stack } from '@mantine/core'
import { useMutation } from '@tanstack/react-query'
import { canShowElectronicCertificate } from '#/domain/retreatCertificateRules'
import { m } from '#/paraglide/messages'
import type { MyRetreatListItem } from '#/repositories/publicRetreatRepo'
import { downloadMyRetreatCertificate } from '#/use-cases/downloadMyRetreatCertificate'

export type CertificateDownloadProps = {
  item: MyRetreatListItem
  sessionToken: string
}

/** AC42: shown once the retreat finished and this person completed it. */
export function CertificateDownload({ item, sessionToken }: CertificateDownloadProps) {
  const download = useMutation({
    mutationFn: () =>
      downloadMyRetreatCertificate({ sessionToken, registrationId: item.registration.id }),
  })

  const show = canShowElectronicCertificate({
    retreatStatus: item.retreat.status,
    participation: item.registration.participation,
    certificateNumber: item.certificateNumber,
  })
  if (!show) return null

  return (
    <Stack gap="xs" data-slot="certificate">
      <Button
        variant="light"
        style={{ alignSelf: 'flex-start' }}
        loading={download.isPending}
        onClick={() => download.mutate()}
      >
        {m.retreat_certificate_download()}
      </Button>
      {download.isError ? (
        <Alert color="red">{m.retreat_certificate_download_error()}</Alert>
      ) : null}
    </Stack>
  )
}
