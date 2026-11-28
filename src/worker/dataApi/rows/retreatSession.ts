import type { RetreatSession, RetreatSessionBuoi } from '#/domain/retreatSession'

export type RetreatSessionRow = {
  id: string
  retreat_id: string
  /** YYYY-MM-DD */
  date: string
  buoi: RetreatSessionBuoi
  /** HH:MM */
  start_time: string
  end_time: string
  noi_dung: string | null
}

export function retreatSessionToRow(session: RetreatSession): RetreatSessionRow {
  return {
    id: session.id,
    retreat_id: session.retreatId,
    date: session.date,
    buoi: session.buoi,
    start_time: session.startTime,
    end_time: session.endTime,
    noi_dung: session.noiDung,
  }
}

export function retreatSessionFromRow(row: RetreatSessionRow): RetreatSession {
  return {
    id: row.id,
    retreatId: row.retreat_id,
    date: row.date,
    buoi: row.buoi,
    startTime: row.start_time,
    endTime: row.end_time,
    noiDung: row.noi_dung ?? '',
  }
}
