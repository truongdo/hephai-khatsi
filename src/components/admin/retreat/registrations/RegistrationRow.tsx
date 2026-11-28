import { ActionIcon, Badge, Button, Checkbox, Group, Menu, Stack, Table, Text } from '@mantine/core'
import { ChevronDown, X } from 'lucide-react'
import { memo } from 'react'
import { TextLink } from '#/components/routing/MantineRouterLinks'
import { rankLabel } from '#/components/filler/fillerFormOptions'
import { emptyCell } from '#/components/admin/emptyCell'
import type { RetreatExtraField, RetreatStatus } from '#/domain/retreat'
import { canSetRoom } from '#/domain/retreatOrgListAccess'
import { m } from '#/paraglide/messages'
import type { RegistrationListItem } from '#/repositories/retreatRegistrationRepo'
import { RoomInput, type RoomInputProps } from '../orgList/RoomInput'
import {
  REGISTRATION_STATUS_COLOR,
  answersSummary,
  eligibilityWarningLabel,
  memberSubtitle,
  memberTitle,
  registeredViaLabel,
  registrationStatusLabel,
} from './registrationLabels'

export type RegistrationRowProps = {
  item: RegistrationListItem
  /** 0-based position in the loaded list. */
  index: number
  extraFields: RetreatExtraField[]
  showOrgUnit: boolean
  /** Retreat status when the Phòng column is shown (R31), null when it is not. */
  roomRetreatStatus: RetreatStatus | null
  selected: boolean
  /** A write on this row is in flight. */
  busy: boolean
  onRoomCommit: RoomInputProps['onCommit']
  onToggle: (id: string) => void
  onApprove: (id: string) => void
  onReject: (id: string) => void
  onReset: (id: string) => void
  onCancel: (id: string) => void
}

type RowActionsProps = Pick<
  RegistrationRowProps,
  'busy' | 'onApprove' | 'onReject' | 'onReset' | 'onCancel'
> & { id: string; status: RegistrationListItem['registration']['status']; name: string }

function RowActions({ id, status, name, busy, onApprove, onReject, onReset, onCancel }: RowActionsProps) {
  return (
    <Group gap="xs" wrap="nowrap">
      {status === 'pending' ? (
        <>
          <Button size="compact-xs" variant="light" loading={busy} onClick={() => onApprove(id)}>
            {m.admin_retreat_registrations_approve()}
          </Button>
          <Button size="compact-xs" color="red" variant="light" disabled={busy} onClick={() => onReject(id)}>
            {m.admin_retreat_registrations_reject()}
          </Button>
        </>
      ) : (
        <Menu position="bottom-end" withinPortal disabled={busy}>
          <Menu.Target>
            <Button
              size="compact-xs"
              variant="default"
              loading={busy}
              rightSection={<ChevronDown size={12} aria-hidden />}
            >
              {m.retreat_review_change()}
            </Button>
          </Menu.Target>
          <Menu.Dropdown>
            {status !== 'approved' && (
              <Menu.Item onClick={() => onApprove(id)}>{m.admin_retreat_registrations_approve()}</Menu.Item>
            )}
            {status !== 'rejected' && (
              <Menu.Item color="red" onClick={() => onReject(id)}>
                {m.admin_retreat_registrations_reject()}
              </Menu.Item>
            )}
            <Menu.Item onClick={() => onReset(id)}>{m.retreat_review_reset()}</Menu.Item>
          </Menu.Dropdown>
        </Menu>
      )}
      <ActionIcon
        variant="subtle"
        color="gray"
        size="sm"
        disabled={busy}
        aria-label={m.retreat_review_cancel_aria({ name })}
        onClick={() => onCancel(id)}
      >
        <X size={14} aria-hidden />
      </ActionIcon>
    </Group>
  )
}

/** Memoised: scrolling and selecting elsewhere re-render only the rows whose props changed. */
export const RegistrationRow = memo(function RegistrationRow({
  item,
  index,
  extraFields,
  showOrgUnit,
  roomRetreatStatus,
  selected,
  busy,
  onRoomCommit,
  onToggle,
  onApprove,
  onReject,
  onReset,
  onCancel,
}: RegistrationRowProps) {
  const { registration, member, orgUnit, warnings } = item
  const name = memberTitle(member)
  const subtitle = memberSubtitle(member)
  const answers = answersSummary(extraFields, registration.extraAnswers)

  return (
    <Table.Tr bg={selected ? 'var(--mantine-primary-color-light)' : undefined}>
      <Table.Td>
        <Checkbox
          checked={selected}
          onChange={() => onToggle(registration.id)}
          aria-label={m.retreat_review_select_aria({ name })}
        />
      </Table.Td>
      <Table.Td>{index + 1}</Table.Td>
      <Table.Td>
        <TextLink to="/admin/members/$id" params={{ id: member.id }} size="sm" c="teal.7" fw={600}>
          {name}
        </TextLink>
        {subtitle && (
          <Text size="xs" c="dimmed">
            {subtitle}
          </Text>
        )}
      </Table.Td>
      {showOrgUnit && <Table.Td>{orgUnit.name}</Table.Td>}
      <Table.Td>
        <Stack gap={4} align="flex-start">
          <Text size="sm">{emptyCell(rankLabel(member.giaoPhamHePhaiRank ?? undefined, member.sanghaType))}</Text>
          {warnings.map((warning) => (
            <Badge key={warning} color="orange" variant="light" radius="sm" tt="none">
              {eligibilityWarningLabel(warning)}
            </Badge>
          ))}
        </Stack>
      </Table.Td>
      <Table.Td>{emptyCell(member.thoGioiTyKheoYear?.toString())}</Table.Td>
      <Table.Td>{emptyCell(member.haLap?.toString())}</Table.Td>
      <Table.Td maw={220}>
        <Text size="xs" lineClamp={2} title={answers || undefined}>
          {emptyCell(answers)}
        </Text>
      </Table.Td>
      <Table.Td>{registeredViaLabel(registration.registeredVia)}</Table.Td>
      {roomRetreatStatus && (
        <Table.Td>
          <RoomInput
            id={registration.id}
            name={name}
            value={registration.room}
            readOnly={!canSetRoom(roomRetreatStatus, registration)}
            onCommit={onRoomCommit}
          />
        </Table.Td>
      )}
      <Table.Td>
        <Stack gap={4} align="flex-start">
          <Badge color={REGISTRATION_STATUS_COLOR[registration.status]} variant="light" radius="sm">
            {registrationStatusLabel(registration.status)}
          </Badge>
          {registration.status === 'rejected' && registration.rejectionReason && (
            <Text size="xs" c="dimmed" lineClamp={2} title={registration.rejectionReason}>
              {m.admin_retreat_registrations_reason({ reason: registration.rejectionReason })}
            </Text>
          )}
        </Stack>
      </Table.Td>
      <Table.Td>
        <RowActions
          id={registration.id}
          status={registration.status}
          name={name}
          busy={busy}
          onApprove={onApprove}
          onReject={onReject}
          onReset={onReset}
          onCancel={onCancel}
        />
      </Table.Td>
    </Table.Tr>
  )
})
