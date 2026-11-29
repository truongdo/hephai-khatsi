import { Anchor, Group, Stack, Text } from '@mantine/core'
import { rankLabel } from '#/components/filler/fillerFormOptions'
import { PUBLIC_INVITE_ID } from '#/domain/invite'
import type { Member } from '#/domain/types'
import { m } from '#/paraglide/messages'

export type MemberRegistrationSummaryProps = {
  member: Member
  /** Resolved name of `member.orgUnitId`; falls back to `member.orgUnitName`. */
  orgUnitName?: string
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <Group gap="xs" wrap="nowrap" align="baseline">
      <Text size="sm" c="dimmed" w={110} style={{ flexShrink: 0 }}>
        {label}
      </Text>
      <Text>{value || '—'}</Text>
    </Group>
  )
}

/** Read-only identity of the signed-in member, with a link to the profile form. */
export function MemberRegistrationSummary({ member, orgUnitName }: MemberRegistrationSummaryProps) {
  return (
    <Stack gap="xs">
      <Text fw={600}>{m.retreat_portal_member_section()}</Text>
      <SummaryRow label={m.filler_field_phap_danh()} value={member.phapDanh ?? ''} />
      <SummaryRow label={m.filler_field_the_danh()} value={member.theDanh ?? ''} />
      <SummaryRow label={m.filler_org_label()} value={orgUnitName ?? member.orgUnitName ?? ''} />
      <SummaryRow
        label={m.filler_field_gp_he_phai()}
        value={rankLabel(member.giaoPhamHePhai?.rank, member.sanghaType) ?? ''}
      />
      <SummaryRow
        label={m.filler_field_ha_lap()}
        value={member.haLap === undefined ? '' : String(member.haLap)}
      />
      <Anchor href={`/f/${PUBLIC_INVITE_ID}/edit/member/${member.id}`} size="sm">
        {m.retreat_portal_update_profile()}
      </Anchor>
    </Stack>
  )
}
