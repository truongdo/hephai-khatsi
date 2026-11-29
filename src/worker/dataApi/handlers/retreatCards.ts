import { canActOnOrgPart } from '#/domain/authz/registrations'
import { canWriteDirectory, isHePhaiScope, type Caller } from '#/domain/authz/caller'
import { canMemberAccessRegistration } from '#/domain/authz/memberSession'
import { DATA_API_MAX_IDS as MAX_IDS } from '#/domain/dataApiLimits'
import { DomainError } from '#/domain/errors'
import type { RetreatAction } from '#/domain/retreatAction'
import type { RetreatCardAttendee, RetreatCardListMeta } from '#/domain/retreatCard'
import {
  assertCanManageOfficialCard,
  assertWithdrawReason,
  canShowElectronicCard,
} from '#/domain/retreatCardRules'
import { RETREAT_ATTENDEE_ORDER_SQL } from '#/domain/retreatAttendeeSort'
import type { Retreat } from '#/domain/retreat'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type { SanghaType } from '#/domain/types'
import type { DataContext } from '../context'
import {
  optionalStringField,
  stringArrayField,
  stringField,
  type Body,
} from '../input'
import { requireMemberSession } from '../memberSession'
import { authorize, type Versioned } from '../records'
import { route, type DataRoute } from '../route'
import {
  registrationFromRow,
  type RegistrationRow,
} from '../rows/registration'
import type { ColumnValue } from '../rows/rowValues'
import { retreatFromRow, type RetreatRow } from '../rows/retreat'
import {
  conflictGuard,
  insertStatement,
  newRecordId,
  runBatch,
  selectAll,
  selectFirst,
} from '../sql'

// Phase 7: attendance cards + QR (R16, R33–R35, AC27–AC29).

type CardListResult = {
  retreat: RetreatCardListMeta
  items: RetreatCardAttendee[]
}

type MyCardResult = {
  retreat: RetreatCardListMeta
  card: RetreatCardAttendee
}

async function readRetreat(db: D1Database, id: string): Promise<Retreat> {
  const row = await selectFirst<RetreatRow>(db, 'SELECT * FROM retreats WHERE id = ?', [id])
  if (!row) throw new DomainError('NOT_FOUND', 'Retreat not found')
  return retreatFromRow(row)
}

async function readRetreatVersioned(
  db: D1Database,
  id: string,
): Promise<{ retreat: Retreat; version: number }> {
  const row = await selectFirst<Versioned<RetreatRow>>(db, 'SELECT * FROM retreats WHERE id = ?', [id])
  if (!row) throw new DomainError('NOT_FOUND', 'Retreat not found')
  return { retreat: retreatFromRow(row), version: row.version }
}

/** R32: unguessable per-retreat token, unrelated to phone / CCCD / member id. */
function newQrToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function actionInsert(
  ctx: DataContext,
  action: Omit<RetreatAction, 'id' | 'actor' | 'at'>,
): D1PreparedStatement {
  return insertStatement(ctx.db, 'retreat_actions', {
    id: newRecordId(),
    retreat_id: action.retreatId,
    org_unit_id: action.orgUnitId,
    action: action.action,
    actor: ctx.caller?.uid ?? '',
    at: ctx.now,
    note: action.note,
    data: action.data ? JSON.stringify(action.data) : null,
  })
}

function retreatStatusFinalizedGuard(db: D1Database, retreatId: string): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO write_conflicts SELECT 1 WHERE NOT EXISTS (
         SELECT 1 FROM retreats WHERE id = ? AND status = 'finalized')`,
    )
    .bind(retreatId)
}

/**
 * Org unit the card list is limited to: giáo đoàn admins always their own;
 * hệ phái may pass one or see every part.
 */
function scopeOrgUnit(caller: Caller, retreat: Retreat, requested: string | undefined): string | null {
  authorize(canWriteDirectory(caller))
  const orgUnitId = requested ?? (isHePhaiScope(caller) ? null : (caller?.claims?.orgUnitId ?? null))
  if (orgUnitId === null) {
    authorize(isHePhaiScope(caller))
    return null
  }
  authorize(canActOnOrgPart(caller, retreat, orgUnitId))
  return orgUnitId
}

function toCardMeta(retreat: Retreat): RetreatCardListMeta {
  return {
    id: retreat.id,
    name: retreat.name,
    type: retreat.type,
    status: retreat.status,
    thoiGianBatDau: retreat.thoiGianBatDau,
    thoiGianKetThuc: retreat.thoiGianKetThuc,
    diaDiem: retreat.diaDiem,
  }
}

type CardListRow = RegistrationRow & {
  m_id: string
  m_sangha_type: SanghaType
  m_rank: string | null
  m_phap_danh: string | null
  m_the_danh: string | null
  m_photo_path: string | null
  o_name: string
  version: number
}

const CARD_SELECT = `
  r.*,
  m.id AS m_id, m.sangha_type AS m_sangha_type, m.giao_pham_he_phai_rank AS m_rank,
  json_extract(m.data, '$.phapDanh') AS m_phap_danh,
  json_extract(m.data, '$.theDanh') AS m_the_danh,
  json_extract(m.data, '$.photoPath') AS m_photo_path,
  o.name AS o_name
`

function toCardAttendee(row: CardListRow): RetreatCardAttendee {
  const registration = registrationFromRow(row)
  if (!registration.qrToken) {
    throw new DomainError('INVALID_STATUS', 'Registration has no QR token')
  }
  return {
    registrationId: registration.id,
    orgUnitId: registration.orgUnitId,
    orgUnitName: row.o_name,
    room: registration.room,
    qrToken: registration.qrToken,
    version: row.version,
    member: {
      id: row.m_id,
      phapDanh: row.m_phap_danh ?? null,
      theDanh: row.m_the_danh ?? null,
      sanghaType: row.m_sangha_type,
      giaoPhamHePhaiRank: row.m_rank,
      photoPath: row.m_photo_path ?? null,
    },
  }
}

function optionalIdList(body: Body, key: string): string[] | undefined {
  if (body[key] == null) return undefined
  return stringArrayField(body, key, MAX_IDS)
}

async function listCards(
  ctx: DataContext,
  input: { retreatId: string; orgUnitId?: string; registrationIds?: string[] },
): Promise<CardListResult> {
  const { db, caller } = ctx
  const retreat = await readRetreat(db, input.retreatId)
  const orgUnitId = scopeOrgUnit(caller, retreat, input.orgUnitId)

  const filters: Array<{ sql: string; params: ColumnValue[] }> = [
    { sql: 'r.retreat_id = ?', params: [input.retreatId] },
    { sql: `r.participation = 'official'`, params: [] },
    { sql: 'r.qr_token IS NOT NULL', params: [] },
  ]
  if (orgUnitId !== null) filters.push({ sql: 'r.org_unit_id = ?', params: [orgUnitId] })
  if (input.registrationIds && input.registrationIds.length > 0) {
    filters.push({
      sql: `r.id IN (${input.registrationIds.map(() => '?').join(', ')})`,
      params: input.registrationIds,
    })
  }

  const where = filters.map((filter) => filter.sql).join(' AND ')
  const rows = await selectAll<CardListRow>(
    db,
    `SELECT ${CARD_SELECT}
     FROM retreat_registrations r
     JOIN members m ON m.id = r.member_id
     JOIN org_units o ON o.id = r.org_unit_id
     WHERE ${where}
     ORDER BY ${RETREAT_ATTENDEE_ORDER_SQL}`,
    filters.flatMap((filter) => filter.params),
  )

  return { retreat: toCardMeta(retreat), items: rows.map(toCardAttendee) }
}

async function reissueQr(
  ctx: DataContext,
  input: { id: string },
): Promise<RetreatCardAttendee> {
  const { db, caller } = ctx
  const row = await selectFirst<Versioned<RegistrationRow>>(
    db,
    'SELECT * FROM retreat_registrations WHERE id = ?',
    [input.id],
  )
  if (!row) throw new DomainError('NOT_FOUND', 'Registration not found')
  const registration = registrationFromRow(row)
  const { retreat } = await readRetreatVersioned(db, registration.retreatId)
  authorize(canActOnOrgPart(caller, retreat, registration.orgUnitId))
  assertCanManageOfficialCard({
    retreatStatus: retreat.status,
    participation: registration.participation,
  })
  if (!registration.qrToken) {
    throw new DomainError('INVALID_STATUS', 'Registration has no QR token')
  }

  const newToken = newQrToken()
  const updated: RetreatRegistration = {
    ...registration,
    qrToken: newToken,
    updatedAt: ctx.now,
  }

  await runBatch(db, [
    retreatStatusFinalizedGuard(db, retreat.id),
    db
      .prepare(
        `UPDATE retreat_registrations
         SET qr_token = ?, updated_at = ?, version = version + 1
         WHERE id = ? AND version = ? AND participation = 'official' AND qr_token IS NOT NULL`,
      )
      .bind(newToken, ctx.now, input.id, row.version),
    conflictGuard(db),
    actionInsert(ctx, {
      retreatId: retreat.id,
      orgUnitId: registration.orgUnitId,
      action: 'reissue_qr',
      note: null,
      data: { registrationId: registration.id },
    }),
  ])

  const member = await selectFirst<{
    id: string
    sangha_type: SanghaType
    giao_pham_he_phai_rank: string | null
    phap_danh: string | null
    the_danh: string | null
    photo_path: string | null
    o_name: string
  }>(
    db,
    `SELECT m.id, m.sangha_type, m.giao_pham_he_phai_rank,
            json_extract(m.data, '$.phapDanh') AS phap_danh,
            json_extract(m.data, '$.theDanh') AS the_danh,
            json_extract(m.data, '$.photoPath') AS photo_path,
            o.name AS o_name
     FROM members m
     JOIN org_units o ON o.id = ?
     WHERE m.id = ?`,
    [registration.orgUnitId, registration.memberId],
  )
  if (!member) throw new DomainError('NOT_FOUND', 'Member not found')

  return {
    registrationId: updated.id,
    orgUnitId: updated.orgUnitId,
    orgUnitName: member.o_name,
    room: updated.room,
    qrToken: newToken,
    version: row.version + 1,
    member: {
      id: member.id,
      phapDanh: member.phap_danh,
      theDanh: member.the_danh,
      sanghaType: member.sangha_type,
      giaoPhamHePhaiRank: member.giao_pham_he_phai_rank,
      photoPath: member.photo_path,
    },
  }
}

async function withdraw(
  ctx: DataContext,
  input: { id: string; reason: string },
): Promise<RetreatRegistration> {
  const { db, caller } = ctx
  const reason = assertWithdrawReason(input.reason)
  const row = await selectFirst<Versioned<RegistrationRow>>(
    db,
    'SELECT * FROM retreat_registrations WHERE id = ?',
    [input.id],
  )
  if (!row) throw new DomainError('NOT_FOUND', 'Registration not found')
  const registration = registrationFromRow(row)
  const { retreat } = await readRetreatVersioned(db, registration.retreatId)
  authorize(canActOnOrgPart(caller, retreat, registration.orgUnitId))
  assertCanManageOfficialCard({
    retreatStatus: retreat.status,
    participation: registration.participation,
  })

  const updated: RetreatRegistration = {
    ...registration,
    participation: 'withdrawn',
    qrToken: null,
    withdrawReason: reason,
    updatedAt: ctx.now,
  }

  await runBatch(db, [
    retreatStatusFinalizedGuard(db, retreat.id),
    db
      .prepare(
        `UPDATE retreat_registrations
         SET participation = 'withdrawn', qr_token = NULL, withdraw_reason = ?,
             updated_at = ?, version = version + 1
         WHERE id = ? AND version = ? AND participation = 'official'`,
      )
      .bind(reason, ctx.now, input.id, row.version),
    conflictGuard(db),
    actionInsert(ctx, {
      retreatId: retreat.id,
      orgUnitId: registration.orgUnitId,
      action: 'withdraw',
      note: reason,
      data: { registrationId: registration.id },
    }),
  ])

  // Staff responses never carry the attendance QR token.
  return { ...updated, qrToken: null }
}

async function myCard(ctx: DataContext, body: Body): Promise<MyCardResult> {
  const session = await requireMemberSession(ctx, body)
  const registrationId = stringField(body, 'registrationId')
  const row = await selectFirst<CardListRow>(
    ctx.db,
    `SELECT ${CARD_SELECT}
     FROM retreat_registrations r
     JOIN members m ON m.id = r.member_id
     JOIN org_units o ON o.id = r.org_unit_id
     WHERE r.id = ?`,
    [registrationId],
  )
  if (!row) throw new DomainError('NOT_FOUND', 'Registration not found')
  const registration = registrationFromRow(row)
  authorize(canMemberAccessRegistration(session, registration))

  const retreat = await readRetreat(ctx.db, registration.retreatId)
  if (
    !canShowElectronicCard({
      retreatStatus: retreat.status,
      participation: registration.participation,
      qrToken: registration.qrToken,
    })
  ) {
    throw new DomainError('NOT_FOUND', 'Electronic card is not available')
  }

  return { retreat: toCardMeta(retreat), card: toCardAttendee(row) }
}

export const retreatCardsRoutes: Record<string, DataRoute> = {
  'retreat-cards/list': route(
    (body) => ({
      retreatId: stringField(body, 'retreatId'),
      orgUnitId: optionalStringField(body, 'orgUnitId'),
      registrationIds: optionalIdList(body, 'registrationIds'),
    }),
    listCards,
  ),
  'registrations/reissue-qr': route((body) => ({ id: stringField(body, 'id') }), reissueQr),
  'registrations/withdraw': route(
    (body) => ({
      id: stringField(body, 'id'),
      reason: stringField(body, 'reason'),
    }),
    withdraw,
  ),
  'my-retreats/card': route((body) => body, myCard),
}
