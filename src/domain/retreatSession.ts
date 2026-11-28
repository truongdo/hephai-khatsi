export type RetreatSessionBuoi = 'sang' | 'chieu' | 'toi' | 'khac'

export type RetreatSession = {
  id: string
  retreatId: string
  /** YYYY-MM-DD */
  date: string
  buoi: RetreatSessionBuoi
  /** HH:MM */
  startTime: string
  /** HH:MM */
  endTime: string
  noiDung: string
}
