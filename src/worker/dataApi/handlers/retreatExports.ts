import { canActOnOrgPart } from '#/domain/authz/registrations'
import { canWriteDirectory, isHePhaiScope, type Caller } from '#/domain/authz/caller'
import { DATA_API_MAX_IDS as MAX_IDS } from '#/domain/dataApiLimits'
import { DomainError } from '#/domain/errors'
import {
  type RetreatExportAttendee,
  type RetreatExportScope,
} from '#/domain/retreatExport'
import { RETREAT_ATTENDEE_ORDER_SQL } from '#/domain/retreatAttendeeSort'
import type { AddressValue } from '#/domain/address'
import type { SanghaType } from '#/domain/types'
import type { Retreat } from '#/domain/retreat'
import { assertCanSetRoom } from '#/domain/retreatOrgListRules'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type {
  ImportRoomsResult,
  ImportRoomsRowError,
  ImportRoomsRowInput,
  RetreatExportRowsResult,
} from '#/repositories/retreatExportRepo'
import type { DataContext } from '../context'
import {
  enumField,
  isPlainObject,
  optionalStringField,
  stringField,
  type Body,
} from '../input'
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
  runBatch,
  selectAll,
  selectByIds,
  selectFirst,
} from '../sql'

// Phase 6: Excel export rows (R26–R30, AC25) and bulk room import (R31, AC26).

const MAX_ROOM_LENGTH = 50
const SCOPES = ['approved_or_official', 'all'] as const satisfies readonly RetreatExportScope[]

async function readRetreat(db: D1Database, id: string): Promise<Retreat> {
  const row = await selectFirst<RetreatRow>(db, 'SELECT * FROM retreats WHERE id = ?', [id])
  if (!row) throw new DomainError('NOT_FOUND', 'Retreat not found')
  return retreatFromRow(row)
}

/**
 * Org unit the export is limited to: giáo đoàn admins always their own;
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

type ExportListRow = RegistrationRow & {
  m_id: string
  m_sangha_type: SanghaType
  m_rank: string | null
  m_year: number | null
  m_sap_xep: string | null
  m_cccd: string | null
  m_phap_danh: string | null
  m_the_danh: string | null
  m_dien_thoai: string | null
  m_ha_lap: number | null
  m_ngay_sinh: string | null
  m_cccd_ngay_cap: string | null
  m_cccd_noi_cap: string | null
  m_dia_chi_json: string | null
  m_temple_name: string | null
  o_name: string
  o_sort_order: number
}

function parseDiaChi(raw: string | null): AddressValue | string | null {
  if (raw == null || raw === '') return null
  if (raw.startsWith('{')) {
    try {
      const value = JSON.parse(raw) as AddressValue
      if (value && typeof value === 'object') return value
    } catch {
      return raw
    }
  }
  return raw
}

function toExportAttendee(row: ExportListRow): RetreatExportAttendee {
  const registration = registrationFromRow(row)
  return {
    registrationId: registration.id,
    orgUnitId: registration.orgUnitId,
    orgUnitName: row.o_name,
    orgUnitSortOrder: row.o_sort_order,
    status: registration.status,
    participation: registration.participation,
    room: registration.room,
    extraAnswers: registration.extraAnswers,
    member: {
      id: row.m_id,
      phapDanh: row.m_phap_danh ?? null,
      theDanh: row.m_the_danh ?? null,
      sanghaType: row.m_sangha_type,
      giaoPhamHePhaiRank: row.m_rank,
      thoGioiTyKheoYear: row.m_year,
      haLap: row.m_ha_lap ?? null,
      sapXepHaLap: row.m_sap_xep,
      ngaySinh: row.m_ngay_sinh ?? null,
      dienThoai: row.m_dien_thoai ?? null,
      cccd: row.m_cccd,
      cccdMeta:
        row.m_cccd_ngay_cap || row.m_cccd_noi_cap
          ? {
              ngayCap: row.m_cccd_ngay_cap ?? undefined,
              noiCap: row.m_cccd_noi_cap ?? undefined,
            }
          : null,
      diaChiThuongTru: parseDiaChi(row.m_dia_chi_json),
      templeName: row.m_temple_name ?? null,
    },
  }
}

const EXPORT_SELECT = `
  r.*,
  m.id AS m_id, m.sangha_type AS m_sangha_type, m.giao_pham_he_phai_rank AS m_rank,
  m.tho_gioi_ty_kheo_year AS m_year, m.sap_xep_ha_lap AS m_sap_xep, m.cccd AS m_cccd,
  json_extract(m.data, '$.phapDanh') AS m_phap_danh,
  json_extract(m.data, '$.theDanh') AS m_the_danh,
  json_extract(m.data, '$.dienThoai') AS m_dien_thoai,
  json_extract(m.data, '$.haLap') AS m_ha_lap,
  json_extract(m.data, '$.ngaySinh') AS m_ngay_sinh,
  json_extract(m.data, '$.cccdMeta.ngayCap') AS m_cccd_ngay_cap,
  json_extract(m.data, '$.cccdMeta.noiCap') AS m_cccd_noi_cap,
  json_extract(m.data, '$.diaChiThuongTru') AS m_dia_chi_json,
  json_extract(t.data, '$.danhHieu') AS m_temple_name,
  o.name AS o_name, o.sort_order AS o_sort_order
`

async function exportRows(
  ctx: DataContext,
  input: { retreatId: string; scope: RetreatExportScope; orgUnitId?: string },
): Promise<RetreatExportRowsResult> {
  const { db, caller } = ctx
  const retreat = await readRetreat(db, input.retreatId)
  const orgUnitId = scopeOrgUnit(caller, retreat, input.orgUnitId)

  const filters: Array<{ sql: string; params: ColumnValue[] }> = [
    { sql: 'r.retreat_id = ?', params: [input.retreatId] },
  ]
  if (orgUnitId !== null) filters.push({ sql: 'r.org_unit_id = ?', params: [orgUnitId] })
  if (input.scope === 'approved_or_official') {
    filters.push({
      sql: `r.status <> 'cancelled'
        AND (r.participation IS NULL OR r.participation <> 'withdrawn')
        AND (r.status = 'approved' OR r.participation IN ('official', 'completed', 'not_passed'))`,
      params: [],
    })
  }

  const where = filters.map((filter) => filter.sql).join(' AND ')
  const rows = await selectAll<ExportListRow>(
    db,
    `SELECT ${EXPORT_SELECT}
     FROM retreat_registrations r
     JOIN members m ON m.id = r.member_id
     JOIN org_units o ON o.id = r.org_unit_id
     LEFT JOIN temples t ON t.id = m.current_temple_id
     WHERE ${where}
     ORDER BY ${RETREAT_ATTENDEE_ORDER_SQL}`,
    filters.flatMap((filter) => filter.params),
  )

  return {
    retreat: {
      id: retreat.id,
      name: retreat.name,
      type: retreat.type,
      extraFields: retreat.extraFields,
    },
    rows: rows.map(toExportAttendee),
  }
}

function retreatStatusGuard(db: D1Database, retreatId: string): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO write_conflicts SELECT 1 WHERE NOT EXISTS (
         SELECT 1 FROM retreats WHERE id = ? AND status IN ('draft', 'open', 'closed', 'finalized'))`,
    )
    .bind(retreatId)
}

function parseRoomValue(room: unknown, row: number): string | null {
  if (room != null && typeof room !== 'string') {
    throw new DomainError('INVALID_INPUT', `rows[${row}].room must be a string`)
  }
  const trimmed = (room ?? '').trim()
  if (trimmed.length > MAX_ROOM_LENGTH) {
    throw new DomainError('INVALID_INPUT', `room must be at most ${MAX_ROOM_LENGTH} characters`)
  }
  return trimmed || null
}

function parseImportRows(body: Body): ImportRoomsRowInput[] {
  const raw = body.rows
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_IDS) {
    throw new DomainError('INVALID_INPUT', `rows must be a non-empty array of at most ${MAX_IDS} items`)
  }
  return raw.map((item, index) => {
    if (!isPlainObject(item)) throw new DomainError('INVALID_INPUT', `rows[${index}] must be an object`)
    const rowNum = item.row
    if (!Number.isInteger(rowNum) || (rowNum as number) < 1) {
      throw new DomainError('INVALID_INPUT', `rows[${index}].row must be a positive integer`)
    }
    return {
      row: rowNum as number,
      id: stringField(item, 'id'),
      room: parseRoomValue(item.room, index),
    }
  })
}

type VersionedRegistration = Versioned<RegistrationRow>

/**
 * R31 / AC26: import rooms from Excel rows. Wrong ids / forbidden / invalid
 * status are reported per row; valid rows are still written in one batch.
 */
async function importRooms(
  ctx: DataContext,
  input: { retreatId: string; rows: ImportRoomsRowInput[] },
): Promise<ImportRoomsResult> {
  const { db, caller } = ctx
  authorize(canWriteDirectory(caller))
  const retreat = await readRetreat(db, input.retreatId)

  const ids = [...new Set(input.rows.map((row) => row.id))]
  const found = new Map(
    (await selectByIds<VersionedRegistration>(db, 'retreat_registrations', ids)).map((row) => [
      row.id,
      row,
    ]),
  )

  const errors: ImportRoomsRowError[] = []
  const updates = new Map<string, { row: VersionedRegistration; room: string | null; registration: RetreatRegistration }>()

  for (const item of input.rows) {
    const dbRow = found.get(item.id)
    if (!dbRow || dbRow.retreat_id !== input.retreatId) {
      errors.push({
        row: item.row,
        id: item.id,
        code: 'NOT_FOUND',
        message: 'Registration not found',
      })
      continue
    }
    const registration = registrationFromRow(dbRow)
    if (!canActOnOrgPart(caller, retreat, registration.orgUnitId)) {
      errors.push({
        row: item.row,
        id: item.id,
        code: 'FORBIDDEN',
        message: 'Not allowed for this org unit',
      })
      continue
    }
    try {
      assertCanSetRoom({
        retreat,
        registrationStatus: registration.status,
        participation: registration.participation,
      })
    } catch (error) {
      const domain = error instanceof DomainError ? error : null
      errors.push({
        row: item.row,
        id: item.id,
        code: domain?.code ?? 'INVALID_STATUS',
        message: domain?.message ?? 'Cannot set room',
      })
      continue
    }
    // Later rows for the same id win (last write in the file).
    updates.set(item.id, {
      row: dbRow,
      room: item.room,
      registration: { ...registration, room: item.room, updatedAt: ctx.now },
    })
  }

  if (updates.size > 0) {
    const statements: D1PreparedStatement[] = [retreatStatusGuard(db, input.retreatId)]
    for (const update of updates.values()) {
      statements.push(
        db
          .prepare(
            'UPDATE retreat_registrations SET room = ?, updated_at = ?, version = version + 1 WHERE id = ? AND version = ?',
          )
          .bind(update.room, ctx.now, update.row.id, update.row.version),
      )
    }
    statements.push(conflictGuard(db))
    await runBatch(db, statements)
  }

  return {
    updated: [...updates.values()].map((update) => ({ ...update.registration, qrToken: null })),
    errors,
  }
}

export const retreatExportsRoutes: Record<string, DataRoute> = {
  'retreat-exports/rows': route(
    (body) => ({
      retreatId: stringField(body, 'retreatId'),
      scope: enumField(body, 'scope', SCOPES),
      orgUnitId: optionalStringField(body, 'orgUnitId'),
    }),
    exportRows,
  ),
  'registrations/import-rooms': route(
    (body) => ({
      retreatId: stringField(body, 'retreatId'),
      rows: parseImportRows(body),
    }),
    importRooms,
  ),
}
