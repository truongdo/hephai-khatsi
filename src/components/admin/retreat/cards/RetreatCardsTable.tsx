import { Button, Checkbox, Group, Table, Text } from '@mantine/core'
import { rankLabel } from '#/components/filler/fillerFormOptions'
import type { RetreatCardAttendee } from '#/domain/retreatCard'
import { m } from '#/paraglide/messages'

export type RetreatCardsTableProps = {
  items: RetreatCardAttendee[]
  selectedIds: ReadonlySet<string>
  onToggle: (id: string, checked: boolean) => void
  onToggleAll: (checked: boolean) => void
  onPreview: (item: RetreatCardAttendee) => void
  onReissue: (item: RetreatCardAttendee) => void
  onWithdraw: (item: RetreatCardAttendee) => void
  busyId?: string | null
  /** Finished retreats: preview/print only. */
  readOnly?: boolean
}

function memberLabel(item: RetreatCardAttendee): string {
  const rank = rankLabel(item.member.giaoPhamHePhaiRank ?? undefined, item.member.sanghaType)
  const name = item.member.phapDanh?.trim() || ''
  const line = [rank, name].filter(Boolean).join(' ').trim()
  return line || item.member.theDanh?.trim() || item.member.id
}

export function RetreatCardsTable({
  items,
  selectedIds,
  onToggle,
  onToggleAll,
  onPreview,
  onReissue,
  onWithdraw,
  busyId = null,
  readOnly = false,
}: RetreatCardsTableProps) {
  const allSelected = items.length > 0 && items.every((item) => selectedIds.has(item.registrationId))

  return (
    <Table striped highlightOnHover withTableBorder>
      <Table.Thead>
        <Table.Tr>
          <Table.Th w={40}>
            <Checkbox
              aria-label={m.retreat_card_select_all()}
              checked={allSelected}
              indeterminate={!allSelected && selectedIds.size > 0}
              onChange={(event) => onToggleAll(event.currentTarget.checked)}
            />
          </Table.Th>
          <Table.Th>{m.retreat_card_col_member()}</Table.Th>
          <Table.Th>{m.retreat_card_col_org()}</Table.Th>
          <Table.Th>{m.retreat_card_col_room()}</Table.Th>
          <Table.Th>{m.retreat_card_col_actions()}</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {items.map((item) => {
          const busy = busyId === item.registrationId
          return (
            <Table.Tr key={item.registrationId}>
              <Table.Td>
                <Checkbox
                  aria-label={memberLabel(item)}
                  checked={selectedIds.has(item.registrationId)}
                  onChange={(event) => onToggle(item.registrationId, event.currentTarget.checked)}
                />
              </Table.Td>
              <Table.Td>
                <Text size="sm" fw={600}>
                  {memberLabel(item)}
                </Text>
                {item.member.theDanh ? (
                  <Text size="xs" c="dimmed">
                    {item.member.theDanh}
                  </Text>
                ) : null}
              </Table.Td>
              <Table.Td>{item.orgUnitName}</Table.Td>
              <Table.Td>{item.room || m.retreat_card_room_empty()}</Table.Td>
              <Table.Td>
                <Group gap="xs" wrap="wrap">
                  <Button
                    size="compact-sm"
                    variant="subtle"
                    disabled={busy}
                    onClick={() => onPreview(item)}
                  >
                    {m.retreat_card_preview()}
                  </Button>
                  {!readOnly ? (
                    <Button
                      size="compact-sm"
                      variant="subtle"
                      loading={busy}
                      onClick={() => onReissue(item)}
                    >
                      {m.retreat_card_reissue()}
                    </Button>
                  ) : null}
                  {!readOnly ? (
                    <Button
                      size="compact-sm"
                      variant="subtle"
                      color="red"
                      disabled={busy}
                      onClick={() => onWithdraw(item)}
                    >
                      {m.retreat_card_withdraw()}
                    </Button>
                  ) : null}
                </Group>
              </Table.Td>
            </Table.Tr>
          )
        })}
      </Table.Tbody>
    </Table>
  )
}
