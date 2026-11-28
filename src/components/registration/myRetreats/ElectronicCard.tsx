import { Alert, Image, Loader, Stack, Text } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { buildCardQrDataUrl } from '#/components/admin/pdf/card/buildCardQrDataUrl'
import { canShowElectronicCard } from '#/domain/retreatCardRules'
import { m } from '#/paraglide/messages'
import type { MyRetreatListItem } from '#/repositories/publicRetreatRepo'

export type ElectronicCardProps = {
  item: MyRetreatListItem
}

function QrImage({ token }: { token: string }) {
  const qr = useQuery({
    queryKey: ['retreat-card-qr', token],
    queryFn: () => buildCardQrDataUrl(token, 220),
    staleTime: Infinity,
  })
  if (qr.isPending) return <Loader size="sm" aria-label="loading" />
  if (qr.isError || !qr.data) {
    return <Alert color="red">{m.retreat_card_error_generic()}</Alert>
  }
  return <Image src={qr.data} alt="QR" w={180} h={180} mx="auto" />
}

/**
 * R35 / AC29: electronic card from `my-retreats/list` data (qr_token already
 * included for the member). No extra API call per row. `my-retreats/card`
 * remains available for a full card refresh when needed.
 */
export function ElectronicCard({ item }: ElectronicCardProps) {
  const show = canShowElectronicCard({
    retreatStatus: item.retreat.status,
    participation: item.registration.participation,
    qrToken: item.registration.qrToken,
  })
  if (!show || !item.registration.qrToken) return null

  return (
    <Stack gap="xs" data-slot="electronic-card" mt="sm">
      <Text fw={600}>{m.retreat_card_electronic_title()}</Text>
      <Text size="sm">{item.retreat.name}</Text>
      {item.registration.room ? (
        <Text size="sm">{m.retreat_card_electronic_room({ room: item.registration.room })}</Text>
      ) : null}
      <QrImage token={item.registration.qrToken} />
    </Stack>
  )
}
