import { Button, Group, Loader, Stack, Text, Title } from '@mantine/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useMemo, useRef, useState } from 'react'
import { useAdminClaim } from '#/auth/useAdminClaim'
import { AdminConfirmDeleteModal } from '#/components/admin/AdminConfirmDeleteModal'
import { AdminDenied } from '#/components/admin/AdminDenied'
import { QueryErrorAlert } from '#/components/admin/QueryErrorAlert'
import { FormStickyActions } from '#/components/FormStickyActions'
import { ButtonLink } from '#/components/routing/MantineRouterLinks'
import {
  canAccessOrgUnit,
  canManageRetreats,
  isHePhaiScope,
  type AuthClaims,
} from '#/domain/authClaims'
import { isoToGmt7Date } from '#/domain/gmt7Date'
import type { Retreat } from '#/domain/retreat'
import { validateRetreatFormFields } from '#/domain/retreatFormValidation'
import { editableRetreatFields } from '#/domain/retreatLifecycle'
import type { RetreatSession } from '#/domain/retreatSession'
import { findSessionScheduleIssues } from '#/domain/retreatSessionSchedule'
import { scheduleScrollToFirstFieldError } from '#/lib/scrollToFirstFieldError'
import { m } from '#/paraglide/messages'
import { adminKeys } from '#/query/adminKeys'
import {
  orgUnitsQuery,
  retreatQuery,
  retreatSessionsQuery,
} from '#/query/adminQueries'
import { retreatRepo } from '#/repositories/retreatRepo'
import { closeRetreat } from '#/use-cases/closeRetreat'
import { createRetreat } from '#/use-cases/createRetreat'
import { deleteRetreat } from '#/use-cases/deleteRetreat'
import { openRetreat } from '#/use-cases/openRetreat'
import { updateRetreat } from '#/use-cases/updateRetreat'
import { RetreatCertificateSection } from './retreat/form/RetreatCertificateSection'
import { RetreatDoiTuongSection } from './retreat/form/RetreatDoiTuongSection'
import {
  NO_ANSWERED_KEYS,
  RetreatExtraFieldsSection,
} from './retreat/form/RetreatExtraFieldsSection'
import {
  RetreatGeneralSection,
  type OrgUnitOption,
} from './retreat/form/RetreatGeneralSection'
import { RetreatRegistrationSection } from './retreat/form/RetreatRegistrationSection'
import { RetreatSessionsSection } from './retreat/form/RetreatSessionsSection'
import { RetreatStaffSection } from './retreat/form/RetreatStaffSection'
import {
  describeFormErrors,
  draftFromRetreat,
  emptyRetreatFormDraft,
  NO_FORM_ERRORS,
  writableFieldsOf,
  type RetreatFormDraft,
  type RetreatFormErrors,
} from './retreat/form/retreatFormDraft'

type RetreatFormPageProps = {
  mode: 'create' | 'edit'
  retreatId?: string
}

type RetreatFormShellProps = {
  mode: 'create' | 'edit'
  claims: AuthClaims
  uid: string
  retreat?: Retreat
  initialSessions: RetreatSession[]
  orgUnitOptions: OrgUnitOption[]
}

function RetreatFormShell({
  mode,
  claims,
  uid,
  retreat,
  initialSessions,
  orgUnitOptions,
}: RetreatFormShellProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isHePhaiScoped = isHePhaiScope(claims)

  const [draft, setDraft] = useState<RetreatFormDraft>(() =>
    retreat
      ? draftFromRetreat(retreat, initialSessions)
      : emptyRetreatFormDraft(
          isHePhaiScoped
            ? { type: 'he_phai', orgUnitId: null }
            : { type: 'giao_doan', orgUnitId: claims.orgUnitId },
        ),
  )
  const [errors, setErrors] = useState<RetreatFormErrors>(NO_FORM_ERRORS)
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  // A create that failed after the retreat existed must retry as an update.
  const createdIdRef = useRef<string | null>(null)
  // Sessions are only sent when the user touched them since the last save.
  const savedSessionsRef = useRef(draft.sessions)

  const status = retreat?.status ?? 'draft'
  const editable = editableRetreatFields(status)
  const retreatId = retreat?.id

  const refreshRetreat = async (saved: Retreat) => {
    queryClient.setQueryData(adminKeys.retreat(saved.id), saved)
    await queryClient.invalidateQueries({
      queryKey: [...adminKeys.all, 'retreats'],
    })
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const fields = writableFieldsOf(draft)
      const existingId = retreatId ?? createdIdRef.current
      const sessionsDirty =
        editable !== 'none' && draft.sessions !== savedSessionsRef.current
      const wantCert = fields.certificate.enabled
      let saved: Retreat

      const persistSessions = async (id: string) => {
        if (!sessionsDirty) return
        const savedSessions = await retreatRepo.saveSessions({
          retreatId: id,
          sessions: draft.sessions,
        })
        savedSessionsRef.current = draft.sessions
        queryClient.setQueryData(adminKeys.retreatSessions(id), savedSessions)
      }

      if (existingId) {
        // Edit: save sessions first so retreats/update can count them for R47.
        await persistSessions(existingId)
        saved = await updateRetreat(claims, { retreatId: existingId, fields })
      } else {
        // Create: Worker rejects certificate without sessions, so create with
        // cert off, save sessions, then enable certificate if requested.
        const createFields = wantCert
          ? {
              ...fields,
              certificate: { ...fields.certificate, enabled: false },
            }
          : fields
        saved = await createRetreat(claims, {
          type: draft.type,
          orgUnitId: draft.type === 'he_phai' ? null : draft.orgUnitId,
          createdBy: uid,
          fields: createFields,
        })
        createdIdRef.current = saved.id
        await persistSessions(saved.id)
        if (wantCert) {
          saved = await updateRetreat(claims, {
            retreatId: saved.id,
            fields,
          })
        }
      }
      if (mode === 'create') {
        await Promise.all(
          draft.staffEmails.map((email) => retreatRepo.addStaff(saved.id, email)),
        )
      }
      return saved
    },
    onSuccess: async (saved) => {
      setSaveSuccess(m.admin_retreats_save_success())
      await refreshRetreat(saved)
      if (mode === 'create') {
        await navigate({
          to: '/admin/retreats/$id/registrations',
          params: { id: saved.id },
        })
      }
    },
    onError: () => setSaveSuccess(null),
  })

  const openMutation = useMutation({
    mutationFn: () => openRetreat(claims, retreatId!),
    onSuccess: refreshRetreat,
  })

  const closeMutation = useMutation({
    mutationFn: () => closeRetreat(claims, retreatId!),
    onSuccess: refreshRetreat,
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteRetreat(claims, retreatId!),
    onSuccess: async () => {
      setConfirmDeleteOpen(false)
      await queryClient.invalidateQueries({
        queryKey: [...adminKeys.all, 'retreats'],
      })
      await navigate({ to: '/admin/retreats' })
    },
    onError: () => setConfirmDeleteOpen(false),
  })

  const handleSave = () => {
    setSaveSuccess(null)
    const result = validateRetreatFormFields(writableFieldsOf(draft), {
      sessionCount: draft.sessions.length,
    })
    const messages = describeFormErrors(result.errors)
    if (mode === 'create' && draft.type === 'giao_doan' && !draft.orgUnitId) {
      messages.orgUnitId = m.retreat_form_error_required()
    }
    if (
      Array.isArray(draft.participatingOrgUnitIds) &&
      draft.participatingOrgUnitIds.length === 0 &&
      draft.type === 'he_phai'
    ) {
      messages.participatingOrgUnitIds = m.retreat_form_error_invalid()
    }
    const sessionsInvalid =
      editable !== 'none' &&
      findSessionScheduleIssues(
        draft.sessions,
        draft.thoiGianBatDau,
        draft.thoiGianKetThuc,
      ).length > 0

    setErrors(Object.keys(messages).length > 0 ? messages : NO_FORM_ERRORS)
    if (Object.keys(messages).length > 0 || sessionsInvalid) {
      scheduleScrollToFirstFieldError()
      return
    }
    saveMutation.mutate()
  }

  const mutationError =
    saveMutation.error?.message ??
    openMutation.error?.message ??
    closeMutation.error?.message ??
    deleteMutation.error?.message

  const canOpen = status === 'draft' || status === 'closed'
  const canClose = status === 'open'
  const canDelete = status === 'draft'
  const todayGmt7 = isoToGmt7Date(new Date().toISOString())

  return (
    <Stack>
      <Group justify="space-between" align="center" wrap="wrap" gap="sm">
        <Title order={2}>
          {mode === 'create'
            ? m.admin_retreats_form_title_create()
            : m.retreat_form_title_edit()}
        </Title>
        {retreatId ? (
          <ButtonLink
            to="/admin/retreats/$id/registrations"
            params={{ id: retreatId }}
            variant="subtle"
          >
            {m.admin_retreat_registrations_back()}
          </ButtonLink>
        ) : (
          <ButtonLink to="/admin/retreats" variant="subtle">
            {m.admin_retreats_back()}
          </ButtonLink>
        )}
      </Group>

      {editable === 'finalizedSubset' && (
        <Text size="sm">{m.retreat_form_locked_finalized()}</Text>
      )}
      {editable === 'none' && (
        <Text size="sm">{m.retreat_form_locked_finished()}</Text>
      )}

      <Stack gap="lg" maw={900} w="100%">
        <RetreatGeneralSection
          mode={mode}
          editable={editable}
          isHePhaiScoped={isHePhaiScoped}
          type={draft.type}
          orgUnitId={draft.orgUnitId}
          orgUnitOptions={orgUnitOptions}
          loai={draft.loai}
          name={draft.name}
          thoiGianBatDau={draft.thoiGianBatDau}
          thoiGianKetThuc={draft.thoiGianKetThuc}
          diaDiem={draft.diaDiem}
          noiDung={draft.noiDung ?? ''}
          setDraft={setDraft}
          errors={errors}
        />
        <RetreatDoiTuongSection
          editable={editable}
          gioiBo={draft.doiTuong.gioiBo}
          minGiaoPham={draft.doiTuong.minGiaoPham}
          minHaLap={draft.doiTuong.minHaLap}
          ghiChu={draft.doiTuong.ghiChu}
          setDraft={setDraft}
        />
        <RetreatRegistrationSection
          editable={editable}
          type={draft.type}
          dangKyMoTu={draft.dangKyMoTu}
          dangKyDongLuc={draft.dangKyDongLuc}
          quyenDangKy={draft.quyenDangKy}
          participatingOrgUnitIds={draft.participatingOrgUnitIds}
          orgUnitOptions={orgUnitOptions}
          setDraft={setDraft}
          errors={errors}
        />
        <RetreatExtraFieldsSection
          editable={editable}
          extraFields={draft.extraFields}
          answeredKeys={NO_ANSWERED_KEYS}
          setDraft={setDraft}
          error={errors.extraFields}
        />
        <RetreatSessionsSection
          editable={editable}
          todayGmt7={todayGmt7}
          sessions={draft.sessions}
          thoiGianBatDau={draft.thoiGianBatDau}
          thoiGianKetThuc={draft.thoiGianKetThuc}
          setDraft={setDraft}
        />
        <RetreatStaffSection
          editable={editable}
          retreatId={retreatId}
          staffEmails={draft.staffEmails}
          setDraft={setDraft}
        />
        <RetreatCertificateSection
          editable={editable}
          enabled={draft.certificate.enabled}
          minRatePct={draft.certificate.minRatePct}
          signerName={draft.certificate.signerName}
          signatureImagePath={draft.certificate.signatureImagePath}
          sealImagePath={draft.certificate.sealImagePath}
          retreatId={retreatId ?? null}
          setDraft={setDraft}
          error={errors.certificate}
        />
      </Stack>

      <FormStickyActions
        status={
          <>
            {mutationError && (
              <Text c="red" size="sm" role="alert">
                {mutationError}
              </Text>
            )}
            {saveSuccess && (
              <Text c="green" size="sm">
                {saveSuccess}
              </Text>
            )}
          </>
        }
      >
        {editable !== 'none' && (
          <Button loading={saveMutation.isPending} onClick={handleSave}>
            {m.admin_retreats_save()}
          </Button>
        )}
        {mode === 'edit' && canOpen && (
          <Button
            variant="outline"
            loading={openMutation.isPending}
            onClick={() => openMutation.mutate()}
          >
            {m.admin_retreats_open()}
          </Button>
        )}
        {mode === 'edit' && canClose && (
          <Button
            variant="outline"
            loading={closeMutation.isPending}
            onClick={() => closeMutation.mutate()}
          >
            {m.admin_retreats_close()}
          </Button>
        )}
        {mode === 'edit' && canDelete && (
          <Button
            variant="outline"
            color="red"
            onClick={() => setConfirmDeleteOpen(true)}
          >
            {m.admin_retreats_delete()}
          </Button>
        )}
      </FormStickyActions>

      <AdminConfirmDeleteModal
        opened={confirmDeleteOpen}
        count={1}
        loading={deleteMutation.isPending}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
      />
    </Stack>
  )
}

export function RetreatFormPage({ mode, retreatId }: RetreatFormPageProps) {
  const claim = useAdminClaim()

  const manageRetreats =
    claim.status === 'admin' &&
    canManageRetreats({ role: claim.role, orgUnitId: claim.orgUnitId })

  const orgUnits = useQuery({
    ...orgUnitsQuery(),
    enabled: manageRetreats,
  })
  const retreat = useQuery({
    ...retreatQuery(retreatId ?? ''),
    enabled: manageRetreats && mode === 'edit' && !!retreatId,
  })
  const sessions = useQuery({
    ...retreatSessionsQuery(retreatId ?? ''),
    enabled: manageRetreats && mode === 'edit' && !!retreatId,
  })

  const orgUnitOptions = useMemo(
    () =>
      (orgUnits.data ?? []).map((unit) => ({ value: unit.id, label: unit.name })),
    [orgUnits.data],
  )

  if (claim.status === 'admin' && !manageRetreats) {
    return <AdminDenied />
  }
  if (claim.status !== 'admin') {
    return <Loader aria-label="loading" />
  }

  const loadError = retreat.error ?? sessions.error
  if (mode === 'edit' && loadError) {
    return <QueryErrorAlert error={loadError} />
  }
  if (mode === 'edit' && (retreat.isPending || sessions.isPending)) {
    return <Loader aria-label="loading" />
  }

  const claims = { role: claim.role, orgUnitId: claim.orgUnitId }
  if (
    mode === 'edit' &&
    retreat.data &&
    !canAccessOrgUnit(claims, retreat.data.orgUnitId)
  ) {
    return <AdminDenied />
  }

  return (
    <RetreatFormShell
      key={retreatId ?? 'new'}
      mode={mode}
      claims={claims}
      uid={claim.uid}
      retreat={retreat.data}
      initialSessions={sessions.data ?? []}
      orgUnitOptions={orgUnitOptions}
    />
  )
}
