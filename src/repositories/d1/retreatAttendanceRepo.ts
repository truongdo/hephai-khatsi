import { dataApi, type DataApiClient } from '#/data/apiClient'
import type { RetreatAttendanceStore } from '#/repositories/retreatAttendanceRepo'

export function createD1RetreatAttendanceRepo(
  api: DataApiClient = dataApi,
): RetreatAttendanceStore {
  return {
    myAssignments: () => api.post('attendance/my-assignments', {}),
    scan: (input) => api.post('attendance/scan', input),
    search: (input) => api.post('attendance/search', input),
    mark: (input) => api.post('attendance/mark', input),
    set: (input) => api.post('attendance/set', input),
    stats: (input) => api.post('attendance/stats', input),
  }
}

export const d1RetreatAttendanceRepo: RetreatAttendanceStore = createD1RetreatAttendanceRepo()
