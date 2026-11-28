import { Alert, Button, Group, Modal, Radio, Stack } from '@mantine/core'
import { useState } from 'react'
import type { RetreatType } from '#/domain/retreat'
import type { RetreatExportKind, RetreatExportScope } from '#/domain/retreatExport'
import { m } from '#/paraglide/messages'
import { exportRetreatExcel } from '#/use-cases/exportRetreatExcel'

export type RetreatExportMenuProps = {
  retreatId: string
  retreatType: RetreatType
  /** Hệ phái-wide view: only then can the export be split per Giáo đoàn. */
  isHePhaiScope: boolean
  disabled?: boolean
}

const KIND_LABELS: Record<RetreatExportKind, () => string> = {
  attendees: () => m.retreat_export_kind_attendees(),
  by_org: () => m.retreat_export_kind_by_org(),
  lodging_cccd: () => m.retreat_export_kind_lodging(),
  by_room: () => m.retreat_export_kind_by_room(),
  with_answers: () => m.retreat_export_kind_answers(),
}

export function RetreatExportMenu({ retreatId, retreatType, isHePhaiScope, disabled }: RetreatExportMenuProps) {
  const [opened, setOpened] = useState(false)
  const [kind, setKind] = useState<RetreatExportKind>('attendees')
  const [scope, setScope] = useState<RetreatExportScope>('approved_or_official')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const kinds: RetreatExportKind[] = ['attendees']
  if (retreatType === 'he_phai' && isHePhaiScope) kinds.push('by_org')
  kinds.push('lodging_cccd', 'by_room', 'with_answers')

  const close = () => {
    setOpened(false)
    setError(null)
  }

  const confirm = async () => {
    setError(null)
    setLoading(true)
    try {
      await exportRetreatExcel({ retreatId, kind, scope })
      setOpened(false)
    } catch {
      setError(m.retreat_export_error_generic())
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button variant="default" disabled={disabled} onClick={() => setOpened(true)}>
        {m.retreat_export_btn()}
      </Button>
      <Modal
        opened={opened}
        onClose={close}
        title={m.retreat_export_title()}
        closeOnClickOutside={!loading}
        closeOnEscape={!loading}
      >
        <Stack>
          <Radio.Group value={kind} onChange={(value) => setKind(value as RetreatExportKind)}>
            <Stack gap="xs">
              {kinds.map((value) => (
                <Radio key={value} value={value} label={KIND_LABELS[value]()} />
              ))}
            </Stack>
          </Radio.Group>
          <Radio.Group
            label={m.retreat_export_scope_label()}
            value={scope}
            onChange={(value) => setScope(value as RetreatExportScope)}
          >
            <Stack gap="xs" mt="xs">
              <Radio value="approved_or_official" label={m.retreat_export_scope_approved()} />
              <Radio value="all" label={m.retreat_export_scope_all()} />
            </Stack>
          </Radio.Group>
          {error && (
            <Alert color="red" role="alert">
              {error}
            </Alert>
          )}
          <Group justify="flex-end">
            <Button variant="default" disabled={loading} onClick={close}>
              {m.retreat_export_cancel()}
            </Button>
            <Button loading={loading} onClick={() => void confirm()}>
              {m.retreat_export_download()}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}
