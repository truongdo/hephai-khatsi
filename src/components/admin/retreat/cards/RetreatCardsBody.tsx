import {
  Alert,
  Button,
  Group,
  Loader,
  Radio,
  Select,
  Stack,
  Text,
} from '@mantine/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { AuthClaims } from '#/domain/authClaims'
import { isHePhaiScope } from '#/domain/authClaims'
import type { Retreat } from '#/domain/retreat'
import type { RetreatCardAttendee, RetreatCardLayout, RetreatCardPrintScope } from '#/domain/retreatCard'
import { toRetreatCardPdfViewModel } from '#/domain/retreatCardPdfViewModel'
import { getMemberPhotoDownloadUrl } from '#/components/filler/memberPhotoUrl'
import { buildCardQrDataUrl } from '#/components/admin/pdf/card/buildCardQrDataUrl'
import {
  buildRetreatCardPdfInputs,
  downloadRetreatCardsPdf,
  renderRetreatCardsPdfBlob,
} from '#/components/admin/pdf/card/renderRetreatCardPdf'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import { m } from '#/paraglide/messages'
import { orgUnitsQuery } from '#/query/adminQueries'
import { retreatCardKeys } from '#/query/retreatCardKeys'
import { retreatCardsQuery } from '#/query/retreatCardQueries'
import { retreatOrgListKeys } from '#/query/retreatOrgListKeys'
import { registrationKeys } from '#/query/registrationKeys'
import { loadRetreatCardsForPrint } from '#/use-cases/printRetreatCards'
import { reissueRetreatCardQr } from '#/use-cases/reissueRetreatCardQr'
import { withdrawRetreatAttendee } from '#/use-cases/withdrawRetreatAttendee'
import { CardPreviewModal } from './CardPreviewModal'
import { ReissueCardModal } from './ReissueCardModal'
import { RetreatCardsTable } from './RetreatCardsTable'
import { WithdrawAttendeeModal } from './WithdrawAttendeeModal'

export type RetreatCardsBodyProps = {
  retreat: Retreat
  claims: AuthClaims
}

function toOrgOptions(data: { id: string; name: string }[] | undefined) {
  return (data ?? []).map((unit) => ({ value: unit.id, label: unit.name }))
}

export function RetreatCardsBody({ retreat, claims }: RetreatCardsBodyProps) {
  const queryClient = useQueryClient()
  const hePhai = isHePhaiScope(claims)
  const defaultOrgFilter = hePhai ? null : claims.orgUnitId
  const [orgFilter, setOrgFilter] = useState<string | null>(defaultOrgFilter)
  const [printScope, setPrintScope] = useState<RetreatCardPrintScope>(hePhai ? 'all' : 'org')
  const [layout, setLayout] = useState<RetreatCardLayout>('a4_8')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [printError, setPrintError] = useState<string | null>(null)
  const [printing, setPrinting] = useState(false)

  const [preview, setPreview] = useState<{
    view: ReturnType<typeof toRetreatCardPdfViewModel>
    qrDataUrl: string
    portraitUrl: string | null
  } | null>(null)
  const [reissueTarget, setReissueTarget] = useState<RetreatCardAttendee | null>(null)
  const [withdrawTarget, setWithdrawTarget] = useState<RetreatCardAttendee | null>(null)
  const [withdrawReason, setWithdrawReason] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)

  const listOrgUnitId = hePhai ? orgFilter : claims.orgUnitId
  const cardsQuery = useQuery({
    ...retreatCardsQuery(retreat.id, listOrgUnitId),
    enabled: retreat.status === 'finalized' || retreat.status === 'finished',
  })
  const orgUnits = useQuery({
    ...orgUnitsQuery(),
    enabled: hePhai && retreat.type === 'he_phai',
    select: toOrgOptions,
  })

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: retreatCardKeys.all }),
      queryClient.invalidateQueries({ queryKey: registrationKeys.all }),
      queryClient.invalidateQueries({ queryKey: retreatOrgListKeys.all }),
    ])

  const reissueMutation = useMutation({
    mutationFn: (id: string) => reissueRetreatCardQr({ claims, id }),
    onSuccess: async () => {
      setReissueTarget(null)
      setActionError(null)
      await invalidate()
    },
    onError: () => setActionError(m.retreat_card_error_generic()),
  })

  const withdrawMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      withdrawRetreatAttendee({ claims, id, reason }),
    onSuccess: async () => {
      setWithdrawTarget(null)
      setWithdrawReason('')
      setActionError(null)
      await invalidate()
    },
    onError: () => setActionError(m.retreat_card_error_generic()),
  })

  if (retreat.status !== 'finalized' && retreat.status !== 'finished') {
    return <Alert color="gray">{m.retreat_card_not_finalized()}</Alert>
  }

  if (cardsQuery.isError) return <QueryErrorAlert error={cardsQuery.error} />
  if (cardsQuery.isPending || !cardsQuery.data) return <Loader aria-label="loading" />

  const items = cardsQuery.data.items
  const readOnly = retreat.status === 'finished'

  const toggle = (id: string, checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const toggleAll = (checked: boolean) => {
    setSelectedIds(checked ? new Set(items.map((item) => item.registrationId)) : new Set())
  }

  const openPreview = async (item: RetreatCardAttendee) => {
    const view = toRetreatCardPdfViewModel(cardsQuery.data.retreat, item)
    const qrDataUrl = await buildCardQrDataUrl(item.qrToken)
    const portraitUrl = view.photoPath ? getMemberPhotoDownloadUrl(view.photoPath) : null
    setPreview({ view, qrDataUrl, portraitUrl })
  }

  const print = async () => {
    setPrintError(null)
    setPrinting(true)
    try {
      const registrationIds =
        printScope === 'selected' ? [...selectedIds] : undefined
      if (printScope === 'selected' && (!registrationIds || registrationIds.length === 0)) {
        setPrintError(m.retreat_card_empty())
        return
      }
      if (printScope === 'org' && !listOrgUnitId) {
        setPrintError(m.retreat_card_org_required())
        return
      }
      const orgUnitId =
        printScope === 'all' ? undefined : (listOrgUnitId ?? undefined)
      const result = await loadRetreatCardsForPrint({
        retreatId: retreat.id,
        ...(orgUnitId ? { orgUnitId } : {}),
        ...(registrationIds ? { registrationIds } : {}),
      })
      if (result.items.length === 0) {
        setPrintError(m.retreat_card_empty())
        return
      }
      const inputs = await buildRetreatCardPdfInputs(result)
      const blob = await renderRetreatCardsPdfBlob(layout, inputs)
      downloadRetreatCardsPdf(blob, `${m.retreat_card_filename()}-${retreat.code || retreat.id}.pdf`)
    } catch {
      setPrintError(m.retreat_card_error_generic())
    } finally {
      setPrinting(false)
    }
  }

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end" wrap="wrap">
        <Radio.Group
          label={m.retreat_card_scope_label()}
          value={printScope}
          onChange={(value) => setPrintScope(value as RetreatCardPrintScope)}
        >
          <Group mt="xs">
            {hePhai ? <Radio value="all" label={m.retreat_card_scope_all()} /> : null}
            <Radio value="org" label={m.retreat_card_scope_org()} />
            <Radio value="selected" label={m.retreat_card_scope_selected()} />
          </Group>
        </Radio.Group>
        <Radio.Group
          label={m.retreat_card_layout_label()}
          value={layout}
          onChange={(value) => setLayout(value as RetreatCardLayout)}
        >
          <Group mt="xs">
            <Radio value="a4_8" label={m.retreat_card_layout_a4_8()} />
            <Radio value="badge_9x13" label={m.retreat_card_layout_badge()} />
          </Group>
        </Radio.Group>
        <Button loading={printing} onClick={() => void print()}>
          {m.retreat_card_print()}
        </Button>
      </Group>

      {hePhai && retreat.type === 'he_phai' ? (
        <Select
          label={m.retreat_card_org_label()}
          clearable
          searchable
          data={orgUnits.data ?? []}
          value={orgFilter}
          onChange={setOrgFilter}
          placeholder={m.retreat_card_scope_all()}
        />
      ) : null}

      {printError ? (
        <Alert color="red" role="alert">
          {printError}
        </Alert>
      ) : null}

      {items.length === 0 ? (
        <Text c="dimmed">{m.retreat_card_empty()}</Text>
      ) : (
        <RetreatCardsTable
          items={items}
          selectedIds={selectedIds}
          onToggle={toggle}
          onToggleAll={toggleAll}
          onPreview={(item) => void openPreview(item)}
          onReissue={(item) => {
            setActionError(null)
            setReissueTarget(item)
          }}
          onWithdraw={(item) => {
            setActionError(null)
            setWithdrawReason('')
            setWithdrawTarget(item)
          }}
          busyId={
            reissueMutation.isPending
              ? reissueMutation.variables
              : withdrawMutation.isPending
                ? withdrawMutation.variables?.id
                : null
          }
          readOnly={readOnly}
        />
      )}

      <CardPreviewModal
        opened={preview != null}
        view={preview?.view ?? null}
        qrDataUrl={preview?.qrDataUrl ?? null}
        portraitUrl={preview?.portraitUrl ?? null}
        onClose={() => setPreview(null)}
      />
      <ReissueCardModal
        opened={reissueTarget != null}
        loading={reissueMutation.isPending}
        error={actionError}
        onClose={() => setReissueTarget(null)}
        onConfirm={() => {
          if (reissueTarget) reissueMutation.mutate(reissueTarget.registrationId)
        }}
      />
      <WithdrawAttendeeModal
        opened={withdrawTarget != null}
        loading={withdrawMutation.isPending}
        error={actionError}
        reason={withdrawReason}
        onReasonChange={setWithdrawReason}
        onClose={() => setWithdrawTarget(null)}
        onConfirm={() => {
          if (withdrawTarget) {
            withdrawMutation.mutate({
              id: withdrawTarget.registrationId,
              reason: withdrawReason,
            })
          }
        }}
      />
    </Stack>
  )
}
