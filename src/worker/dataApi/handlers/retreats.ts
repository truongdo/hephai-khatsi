import { canListDirectory } from '#/domain/authz/caller'
import { canCreateRetreat, canDeleteRetreat, canUpdateRetreat } from '#/domain/authz/retreats'
import { DomainError } from '#/domain/errors'
import {
  DEFAULT_RETREAT_CERTIFICATE,
  DEFAULT_RETREAT_DOI_TUONG,
  RETREAT_LOAI_VALUES,
  RETREAT_STATUSES,
  validateRetreatFields,
  type QuyenDangKy,
  type Retreat,
  type RetreatCertificate,
  type RetreatDoiTuong,
  type RetreatExtraField,
  type RetreatExtraFieldKind,
  type RetreatMinGiaoPham,
  type RetreatStatus,
  type RetreatWritableFields,
} from '#/domain/retreat'
import type { DataContext } from '../context'
import {
  enumField,
  isPlainObject,
  objectField,
  optionalBooleanField,
  optionalEnumField,
  optionalIntField,
  optionalObjectField,
  optionalStringField,
  stringField,
  stringArrayField,
  type Body,
} from '../input'
import { eq, listPage } from '../listPage'
import { authorize, type Versioned } from '../records'
import { route, type DataRoute } from '../route'
import { retreatFromRow, retreatToRow, type RetreatRow } from '../rows/retreat'
import {
  conflictGuard,
  deleteVersionedStatement,
  insertNewStatement,
  newRecordId,
  runBatch,
  selectFirst,
  updateVersionedStatement,
} from '../sql'

// Ports of the RetreatStore methods of src/repositories/retreatRepo.ts.

// Only open / close go through `retreats/set-status` for now; finalize and finish need their own steps.
const SET_STATUS_VALUES: readonly RetreatStatus[] = ['draft', 'open', 'closed']
const QUYEN_DANG_KY: readonly QuyenDangKy[] = ['tu_dang_ky', 'proxy_only', 'both']
const DEFAULT_PAGE_SIZE = 25
const MAX_PAGE_SIZE = 100
const MAX_EXTRA_FIELDS = 50
const MAX_PARTICIPATING_ORG_UNITS = 200
const EXTRA_FIELD_KINDS: readonly RetreatExtraFieldKind[] = [
  'short_text',
  'paragraph',
  'number',
  'date',
  'boolean',
  'single_choice',
]
const GIOI_BO_VALUES: readonly RetreatDoiTuong['gioiBo'][] = ['both', 'tang', 'ni']
const MIN_GIAO_PHAM_VALUES: readonly RetreatMinGiaoPham[] = ['sa_di', 'ty_kheo', 'dai_duc', 'thuong_toa']

type StoredRetreat = { retreat: Retreat; version: number }

async function readRetreat(db: D1Database, id: string): Promise<StoredRetreat | null> {
  const row = await selectFirst<Versioned<RetreatRow>>(db, 'SELECT * FROM retreats WHERE id = ?', [id])
  return row ? { retreat: retreatFromRow(row), version: row.version } : null
}

async function requireRetreat(db: D1Database, id: string): Promise<StoredRetreat> {
  const stored = await readRetreat(db, id)
  if (!stored) throw new DomainError('NOT_FOUND', 'Retreat not found')
  return stored
}

async function writeUpdate(ctx: DataContext, before: StoredRetreat, after: Retreat): Promise<void> {
  authorize(canUpdateRetreat(ctx.caller, before.retreat, after))
  await runBatch(ctx.db, [
    updateVersionedStatement(ctx.db, 'retreats', retreatToRow(after), before.version),
    conflictGuard(ctx.db),
  ])
}

/** Short code for certificate numbers (unique column; a clash fails the insert). */
function newRetreatCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(3))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function create(
  ctx: DataContext,
  input: { orgUnitId: string; fields: RetreatWritableFields },
): Promise<Retreat> {
  validateRetreatFields(input.fields)
  const retreat: Retreat = {
    id: newRecordId(),
    type: 'giao_doan',
    orgUnitId: input.orgUnitId,
    code: newRetreatCode(),
    status: 'draft',
    finalizedAt: null,
    finishedAt: null,
    // The creator is the caller, not a body field.
    createdBy: ctx.caller?.uid ?? '',
    createdAt: ctx.now,
    updatedAt: ctx.now,
    ...input.fields,
  }
  authorize(canCreateRetreat(ctx.caller, retreat))
  await runBatch(ctx.db, [insertNewStatement(ctx.db, 'retreats', retreatToRow(retreat)), conflictGuard(ctx.db)])
  return retreat
}

async function update(
  ctx: DataContext,
  input: { id: string; fields: RetreatWritableFields },
): Promise<Retreat> {
  validateRetreatFields(input.fields)
  const stored = await requireRetreat(ctx.db, input.id)
  const existing = stored.retreat
  const retreat: Retreat = {
    ...existing,
    ...input.fields,
    id: existing.id,
    type: existing.type,
    orgUnitId: existing.orgUnitId,
    status: existing.status,
    createdBy: existing.createdBy,
    createdAt: existing.createdAt,
    updatedAt: ctx.now,
  }
  await writeUpdate(ctx, stored, retreat)
  return retreat
}

/** Allowed transitions are checked by authz (see `isValidStatusTransition`). */
async function setStatus(
  ctx: DataContext,
  input: { id: string; status: RetreatStatus },
): Promise<Retreat> {
  const stored = await requireRetreat(ctx.db, input.id)
  const retreat: Retreat = { ...stored.retreat, status: input.status, updatedAt: ctx.now }
  await writeUpdate(ctx, stored, retreat)
  return retreat
}

async function deleteRetreat(ctx: DataContext, input: { id: string }): Promise<{ ok: true }> {
  const stored = await readRetreat(ctx.db, input.id)
  if (!stored) return { ok: true }
  authorize(canDeleteRetreat(ctx.caller, stored.retreat))
  await runBatch(ctx.db, [
    deleteVersionedStatement(ctx.db, 'retreats', input.id, stored.version),
    conflictGuard(ctx.db),
  ])
  return { ok: true }
}

async function getById(ctx: DataContext, input: { id: string }): Promise<Retreat | null> {
  return (await readRetreat(ctx.db, input.id))?.retreat ?? null
}

async function list(
  ctx: DataContext,
  input: { orgUnitId?: string; status?: RetreatStatus; limit: number; cursor?: string },
) {
  authorize(canListDirectory(ctx.caller, { orgUnitId: input.orgUnitId ?? null }))
  const page = await listPage<RetreatRow>(ctx.db, {
    table: 'retreats',
    filters: [eq('org_unit_id', input.orgUnitId), eq('status', input.status)],
    sortColumn: 'updated_at',
    sortDir: 'desc',
    limit: input.limit,
    cursor: input.cursor,
  })
  return { items: page.items.map(retreatFromRow), nextCursor: page.nextCursor }
}

// --- routes ---

function parseExtraFields(fields: Body): RetreatExtraField[] {
  const value = fields.extraFields
  if (!Array.isArray(value) || value.length > MAX_EXTRA_FIELDS || !value.every(isPlainObject)) {
    throw new DomainError('INVALID_INPUT', `extraFields must be a list of at most ${MAX_EXTRA_FIELDS} objects`)
  }
  return value.map((field) => {
    if (typeof field.key !== 'string' || typeof field.label !== 'string' || typeof field.required !== 'boolean') {
      throw new DomainError('INVALID_INPUT', 'extraFields items need key, label and required')
    }
    const kind = optionalEnumField(field, 'kind', EXTRA_FIELD_KINDS) ?? 'short_text'
    const options = field.options === undefined ? undefined : stringArrayField(field, 'options', MAX_EXTRA_FIELDS)
    return { key: field.key, label: field.label, kind, required: field.required, ...(options && { options }) }
  })
}

function nullableIntField(body: Body, key: string, max: number): number | null {
  return optionalIntField(body, key, { min: 0, max }) ?? null
}

/** `doiTuong`, or the legacy free-text `doiTuongThamDu` as its `ghiChu`. */
function parseDoiTuong(fields: Body): RetreatDoiTuong {
  const doiTuong = optionalObjectField(fields, 'doiTuong')
  if (!doiTuong) {
    const legacy = fields.doiTuongThamDu
    return { ...DEFAULT_RETREAT_DOI_TUONG, ghiChu: typeof legacy === 'string' ? legacy : '' }
  }
  if (typeof doiTuong.ghiChu !== 'string') {
    throw new DomainError('INVALID_INPUT', 'fields.doiTuong.ghiChu must be a string')
  }
  return {
    gioiBo: enumField(doiTuong, 'gioiBo', GIOI_BO_VALUES),
    minGiaoPham: optionalEnumField(doiTuong, 'minGiaoPham', MIN_GIAO_PHAM_VALUES) ?? null,
    minHaLap: nullableIntField(doiTuong, 'minHaLap', 200),
    ghiChu: doiTuong.ghiChu,
  }
}

function parseCertificate(fields: Body): RetreatCertificate {
  const certificate = optionalObjectField(fields, 'certificate')
  if (!certificate) return { ...DEFAULT_RETREAT_CERTIFICATE }
  if (certificate.signerName !== undefined && typeof certificate.signerName !== 'string') {
    throw new DomainError('INVALID_INPUT', 'fields.certificate.signerName must be a string')
  }
  return {
    enabled: optionalBooleanField(certificate, 'enabled') ?? DEFAULT_RETREAT_CERTIFICATE.enabled,
    minRatePct: optionalIntField(certificate, 'minRatePct', { min: 0, max: 100 }) ?? DEFAULT_RETREAT_CERTIFICATE.minRatePct,
    signerName: certificate.signerName ?? '',
    signatureImagePath: optionalStringField(certificate, 'signatureImagePath') ?? null,
    sealImagePath: optionalStringField(certificate, 'sealImagePath') ?? null,
  }
}

function parseParticipatingOrgUnitIds(fields: Body): Retreat['participatingOrgUnitIds'] {
  if (fields.participatingOrgUnitIds == null || fields.participatingOrgUnitIds === 'all') return 'all'
  return stringArrayField(fields, 'participatingOrgUnitIds', MAX_PARTICIPATING_ORG_UNITS)
}

const REQUIRED_TEXT_FIELDS = [
  'name',
  'diaDiem',
  'thoiGianBatDau',
  'thoiGianKetThuc',
  'dangKyMoTu',
  'dangKyDongLuc',
] as const

/** Only the writable fields, so nothing else reaches the `data` JSON. */
function parseFields(body: Body): RetreatWritableFields {
  const fields = objectField(body, 'fields')
  const text = Object.fromEntries(
    REQUIRED_TEXT_FIELDS.map((key) => {
      if (typeof fields[key] !== 'string') {
        throw new DomainError('INVALID_INPUT', `fields.${key} must be a string`)
      }
      return [key, fields[key]]
    }),
  ) as Record<(typeof REQUIRED_TEXT_FIELDS)[number], string>
  if (fields.noiDung !== undefined && typeof fields.noiDung !== 'string') {
    throw new DomainError('INVALID_INPUT', 'fields.noiDung must be a string')
  }
  return {
    ...text,
    ...(fields.noiDung !== undefined && { noiDung: fields.noiDung }),
    loai: optionalEnumField(fields, 'loai', RETREAT_LOAI_VALUES) ?? 'khac',
    doiTuong: parseDoiTuong(fields),
    extraFields: parseExtraFields(fields),
    quyenDangKy: enumField(fields, 'quyenDangKy', QUYEN_DANG_KY),
    participatingOrgUnitIds: parseParticipatingOrgUnitIds(fields),
    certificate: parseCertificate(fields),
  }
}

export const retreatRoutes: Record<string, DataRoute> = {
  'retreats/get': route((body) => ({ id: stringField(body, 'id') }), getById),
  'retreats/list': route(
    (body) => ({
      orgUnitId: optionalStringField(body, 'orgUnitId'),
      status: optionalEnumField(body, 'status', RETREAT_STATUSES),
      limit: optionalIntField(body, 'limit', { min: 1, max: MAX_PAGE_SIZE }) ?? DEFAULT_PAGE_SIZE,
      cursor: optionalStringField(body, 'cursor'),
    }),
    list,
  ),
  'retreats/create': route(
    (body) => ({ orgUnitId: stringField(body, 'orgUnitId'), fields: parseFields(body) }),
    create,
  ),
  'retreats/update': route(
    (body) => ({ id: stringField(body, 'id'), fields: parseFields(body) }),
    update,
  ),
  'retreats/set-status': route(
    (body) => ({ id: stringField(body, 'id'), status: enumField(body, 'status', SET_STATUS_VALUES) }),
    setStatus,
  ),
  'retreats/delete': route((body) => ({ id: stringField(body, 'id') }), deleteRetreat),
}
