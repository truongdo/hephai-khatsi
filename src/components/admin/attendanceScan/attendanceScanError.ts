import { isDomainError } from '#/domain/errors'
import { m } from '#/paraglide/messages'

export type AttendanceErrorKind = 'offline' | 'forbidden' | 'generic'

/** A failed `fetch` rejects with a TypeError; the Data API client rethrows it untouched. */
export function attendanceErrorKind(error: unknown): AttendanceErrorKind {
  if (isDomainError(error)) {
    return error.code === 'FORBIDDEN' ? 'forbidden' : 'generic'
  }
  if (error instanceof TypeError || !navigator.onLine) return 'offline'
  return 'generic'
}

export function attendanceErrorMessage(kind: AttendanceErrorKind): string {
  switch (kind) {
    case 'offline':
      return m.retreat_attendance_offline()
    case 'forbidden':
      return m.retreat_attendance_error_forbidden()
    case 'generic':
      return m.retreat_attendance_error_generic()
  }
}
