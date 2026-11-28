import { Stack, Text, Title } from '@mantine/core'
import type { RetreatSelfRegistrationGateCode } from '#/domain/retreatRegistrationGate'
import { m } from '#/paraglide/messages'
import { MemberVerifyForm, type MemberVerifyFormProps } from './MemberVerifyForm'
import { RetreatRegistrationGateAlert } from './RetreatRegistrationGateAlert'

export type RetreatRegistrationEntryProps = Pick<
  MemberVerifyFormProps,
  'onStart' | 'onVerify' | 'onNotFound'
> & {
  retreatName: string
  /** Fixed org unit of a giáo đoàn retreat; hệ phái retreats have none. */
  orgUnitName?: string
  gateCode?: RetreatSelfRegistrationGateCode | null
  newMemberBlocked?: boolean
}

export function RetreatRegistrationEntry({
  retreatName,
  orgUnitName,
  gateCode = null,
  newMemberBlocked = false,
  onStart,
  onVerify,
  onNotFound,
}: RetreatRegistrationEntryProps) {
  return (
    <Stack gap="lg">
      <Title order={1}>{m.registration_entry_title()}</Title>
      <Text fw={600}>{retreatName}</Text>
      {orgUnitName ? (
        <Stack gap={4}>
          <Text size="sm" fw={500}>
            {m.filler_org_label()}
          </Text>
          <Text>{orgUnitName}</Text>
        </Stack>
      ) : null}

      <MemberVerifyForm onStart={onStart} onVerify={onVerify} onNotFound={onNotFound} />

      {newMemberBlocked && gateCode ? <RetreatRegistrationGateAlert gateCode={gateCode} /> : null}
    </Stack>
  )
}
