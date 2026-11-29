import { Alert, Button, Group, Loader, Stack } from '@mantine/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import type { AuthClaims } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import { canFinishRetreat } from '#/domain/retreatFinishAccess'
import { m } from '#/paraglide/messages'
import { adminKeys } from '#/query/adminKeys'
import { retreatAttendanceKeys } from '#/query/retreatAttendanceKeys'
import { finishSummaryQuery } from '#/query/retreatFinishQueries'
import { retreatRegistrationKeys } from '#/query/retreatRegistrationKeys'
import { downloadRetreatCertificates } from '#/use-cases/downloadRetreatCertificates'
import { exportRetreatReport } from '#/use-cases/exportRetreatReport'
import { finishRetreat } from '#/use-cases/finishRetreat'
import { FinishConfirmModal } from './FinishConfirmModal'
import { FinishOrgsTable } from './FinishOrgsTable'
import { FinishStatsStrip } from './FinishStatsStrip'

export type RetreatFinishBodyProps = {
  retreat: Retreat
  claims: AuthClaims
}

/** Body of the retreat detail "Kết thúc" tab: finish action, then the summary. */
export function RetreatFinishBody({ retreat, claims }: RetreatFinishBodyProps) {
  const queryClient = useQueryClient()
  const finished = retreat.status === 'finished'
  const [confirmOpen, setConfirmOpen] = useState(false)

  const summary = useQuery({ ...finishSummaryQuery(retreat.id), enabled: finished })

  const finish = useMutation({
    mutationFn: () => finishRetreat({ claims, retreat }),
    onSuccess: ({ retreat: saved }) => {
      setConfirmOpen(false)
      queryClient.setQueryData(adminKeys.retreat(saved.id), saved)
      // Participation, attendance and the lists change with the status.
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: [...adminKeys.all, 'retreats'] }),
        queryClient.invalidateQueries({ queryKey: retreatRegistrationKeys.all(retreat.id) }),
        queryClient.invalidateQueries({ queryKey: retreatAttendanceKeys.all }),
      ])
    },
  })

  const exportReport = useMutation({
    mutationFn: () => {
      if (!summary.data) throw new Error('summary missing')
      return exportRetreatReport({ retreatId: retreat.id, summary: summary.data })
    },
  })

  const downloadCertificates = useMutation({
    mutationFn: () =>
      downloadRetreatCertificates({ retreatId: retreat.id, retreatCode: retreat.code }),
  })

  if (retreat.status !== 'finalized' && !finished) {
    return <Alert color="gray">{m.retreat_finish_not_finalized()}</Alert>
  }

  if (!finished) {
    if (!canFinishRetreat(claims, retreat)) {
      return <Alert color="gray">{m.retreat_finish_organizer_only()}</Alert>
    }
    return (
      <Stack gap="md" align="flex-start">
        <Button color="red" onClick={() => setConfirmOpen(true)}>
          {m.retreat_finish_button()}
        </Button>
        <FinishConfirmModal
          retreatId={retreat.id}
          opened={confirmOpen}
          finishing={finish.isPending}
          error={finish.isError ? m.retreat_finish_error_finish() : null}
          onClose={() => {
            finish.reset()
            setConfirmOpen(false)
          }}
          onConfirm={() => finish.mutate()}
        />
      </Stack>
    )
  }

  if (summary.isError) return <QueryErrorAlert error={summary.error} />
  if (!summary.data) return <Loader aria-label="loading" />

  return (
    <Stack gap="md">
      <Alert color="gray">{m.retreat_finish_done_readonly()}</Alert>
      <Group justify="flex-end">
        <Button
          loading={downloadCertificates.isPending}
          disabled={summary.data.certificateCount === 0}
          onClick={() => downloadCertificates.mutate()}
        >
          {m.retreat_finish_download_certs()}
        </Button>
        <Button loading={exportReport.isPending} onClick={() => exportReport.mutate()}>
          {m.retreat_finish_export()}
        </Button>
      </Group>
      {exportReport.isError ? (
        <Alert color="red">{m.retreat_finish_error_export()}</Alert>
      ) : null}
      {downloadCertificates.isError ? (
        <Alert color="red">{m.retreat_certificate_download_all_error()}</Alert>
      ) : null}
      <FinishStatsStrip summary={summary.data} />
      <FinishOrgsTable orgs={summary.data.orgs} />
    </Stack>
  )
}
