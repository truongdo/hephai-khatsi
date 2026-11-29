import { Button, Group, Image, Modal, Stack, Text } from '@mantine/core'
import type { RetreatCardPdfViewModel } from '#/domain/retreatCardPdfViewModel'
import { m } from '#/paraglide/messages'

export type CardPreviewModalProps = {
  opened: boolean
  view: RetreatCardPdfViewModel | null
  qrDataUrl: string | null
  portraitUrl: string | null
  onClose: () => void
}

export function CardPreviewModal({
  opened,
  view,
  qrDataUrl,
  portraitUrl,
  onClose,
}: CardPreviewModalProps) {
  return (
    <Modal opened={opened} onClose={onClose} title={m.retreat_card_preview_title()} size="md">
      {view ? (
        <Stack gap="sm">
          <Group align="flex-start" wrap="nowrap">
            <Stack gap={4} style={{ flex: 1 }}>
              <Text fw={700}>{view.retreatName}</Text>
              {view.dateRange ? <Text size="sm">{view.dateRange}</Text> : null}
              {view.diaDiem ? <Text size="sm">{view.diaDiem}</Text> : null}
              <Text fw={600}>{view.danhXungPhapDanh || '—'}</Text>
              {view.theDanh ? (
                <Text size="sm">
                  {m.retreat_card_label_the_danh()}: {view.theDanh}
                </Text>
              ) : null}
              <Text size="sm">
                {m.retreat_card_label_org()}: {view.orgUnitName}
              </Text>
              <Text size="sm">
                {m.retreat_card_label_room()}: {view.room || m.retreat_card_room_empty()}
              </Text>
            </Stack>
            <Stack gap="xs" align="center">
              {portraitUrl ? (
                <Image src={portraitUrl} alt="" w={72} h={96} fit="cover" radius="sm" />
              ) : null}
              {qrDataUrl ? <Image src={qrDataUrl} alt="QR" w={120} h={120} /> : null}
            </Stack>
          </Group>
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              {m.retreat_card_close()}
            </Button>
          </Group>
        </Stack>
      ) : null}
    </Modal>
  )
}
