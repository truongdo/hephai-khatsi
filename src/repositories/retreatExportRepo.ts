import type {
  RetreatExportAttendee,
  RetreatExportMeta,
  RetreatExportScope,
} from '#/domain/retreatExport'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import { d1RetreatExportRepo } from '#/repositories/d1/retreatExportRepo'

export type RetreatExportRowsResult = {
  retreat: RetreatExportMeta
  rows: RetreatExportAttendee[]
}

export type ImportRoomsRowInput = {
  /** Spreadsheet row number (1-based, for error messages). */
  row: number
  id: string
  room: string | null
}

export type ImportRoomsRowError = {
  row: number
  id: string
  code: string
  message: string
}

export type ImportRoomsResult = {
  updated: RetreatRegistration[]
  errors: ImportRoomsRowError[]
}

export type RetreatExportStore = {
  rows: (input: {
    retreatId: string
    scope: RetreatExportScope
  }) => Promise<RetreatExportRowsResult>
  importRooms: (input: {
    retreatId: string
    rows: ImportRoomsRowInput[]
  }) => Promise<ImportRoomsResult>
}

export const retreatExportRepo: RetreatExportStore = d1RetreatExportRepo
