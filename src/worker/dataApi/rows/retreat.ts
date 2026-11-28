import { isoToGmt7Date } from '#/domain/gmt7Date'
import {
  DEFAULT_RETREAT_CERTIFICATE,
  DEFAULT_RETREAT_DOI_TUONG,
  type Retreat,
  type RetreatExtraField,
  type RetreatLoai,
  type RetreatStatus,
  type RetreatType,
} from '#/domain/retreat'
import { fromDataColumn, toColumn, toDataColumn } from './rowValues'

export type RetreatRow = {
  id: string
  type: RetreatType
  /** NULL iff type = 'he_phai'. */
  org_unit_id: string | null
  loai: RetreatLoai
  code: string
  status: RetreatStatus
  /** YYYY-MM-DD (GMT+7), derived from `thoiGianBatDau` for list filters / sort. */
  start_date: string | null
  end_date: string | null
  finalized_at: string | null
  finished_at: string | null
  created_by: string
  created_at: string
  updated_at: string
  data: string
}

type RetreatColumnFields =
  | 'id'
  | 'type'
  | 'orgUnitId'
  | 'loai'
  | 'code'
  | 'status'
  | 'finalizedAt'
  | 'finishedAt'
  | 'createdBy'
  | 'createdAt'
  | 'updatedAt'

type RetreatData = Omit<Retreat, RetreatColumnFields>

/**
 * `data` as stored before migration 0004 (and still in rows the migration
 * rewrote only partially): every field the lifecycle added may be missing.
 */
type StoredRetreatData = Omit<
  RetreatData,
  'doiTuong' | 'extraFields' | 'certificate' | 'participatingOrgUnitIds'
> & {
  doiTuong?: Retreat['doiTuong']
  /** Legacy free text, now `doiTuong.ghiChu`. */
  doiTuongThamDu?: string
  extraFields: Array<Omit<RetreatExtraField, 'kind'> & { kind?: RetreatExtraField['kind'] }>
  certificate?: Retreat['certificate']
  participatingOrgUnitIds?: Retreat['participatingOrgUnitIds']
}

/** GMT+7 calendar date of an ISO timestamp, or NULL when empty/invalid. */
function dateColumn(iso: string): string | null {
  const day = isoToGmt7Date(iso)
  return day || null
}

export function retreatToRow(retreat: Retreat): RetreatRow {
  const {
    id,
    type,
    orgUnitId,
    loai,
    code,
    status,
    finalizedAt,
    finishedAt,
    createdBy,
    createdAt,
    updatedAt,
    ...data
  } = retreat
  return {
    id,
    type,
    org_unit_id: toColumn(orgUnitId),
    loai,
    code,
    status,
    start_date: dateColumn(data.thoiGianBatDau),
    end_date: dateColumn(data.thoiGianKetThuc),
    finalized_at: toColumn(finalizedAt),
    finished_at: toColumn(finishedAt),
    created_by: createdBy,
    created_at: createdAt,
    updated_at: updatedAt,
    data: toDataColumn(data satisfies RetreatData),
  }
}

/** Applies the legacy-JSON defaults (contract item 2) to a stored `data`. */
function retreatDataFromColumn(json: string): RetreatData {
  const { doiTuongThamDu, doiTuong, extraFields, certificate, participatingOrgUnitIds, ...rest } =
    fromDataColumn<StoredRetreatData>(json)
  return {
    ...rest,
    doiTuong:
      doiTuong ?? { ...DEFAULT_RETREAT_DOI_TUONG, ghiChu: doiTuongThamDu ?? '' },
    extraFields: extraFields.map((field) => ({ ...field, kind: field.kind ?? 'short_text' })),
    certificate: certificate ?? { ...DEFAULT_RETREAT_CERTIFICATE },
    participatingOrgUnitIds: participatingOrgUnitIds ?? 'all',
  }
}

export function retreatFromRow(row: RetreatRow): Retreat {
  return {
    ...retreatDataFromColumn(row.data),
    id: row.id,
    type: row.type,
    orgUnitId: row.org_unit_id,
    loai: row.loai,
    code: row.code,
    status: row.status,
    finalizedAt: row.finalized_at,
    finishedAt: row.finished_at,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}
