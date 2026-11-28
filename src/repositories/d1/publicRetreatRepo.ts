import { dataApi, type DataApiClient } from '#/data/apiClient'
import type {
  MemberSessionGrant,
  MemberSessionStartOutcome,
  MyRetreatListItem,
  PublicOpenRetreatItem,
  PublicRetreatStore,
} from '#/repositories/publicRetreatRepo'
import type { Retreat } from '#/domain/retreat'
import type { RetreatRegistration } from '#/domain/retreatRegistration'

// PublicRetreatStore over the public member portal routes
// (src/worker/dataApi/handlers/publicRetreats.ts). No Firebase token: member
// routes name their member session token in the body.

export function createD1PublicRetreatRepo(api: DataApiClient = dataApi): PublicRetreatStore {
  return {
    async listOpen() {
      const { items } = await api.post<{ items: PublicOpenRetreatItem[] }>(
        'public-retreats/list-open',
      )
      return items
    },
    getById: (id) => api.post<Retreat | null>('public-retreats/get', { id }),
    async startSession(phone) {
      const { outcome } = await api.post<{ outcome: MemberSessionStartOutcome }>(
        'member-session/start',
        { phone },
      )
      return outcome
    },
    verifySession: ({ phone, cccd, ngaySinh }) =>
      api.post<MemberSessionGrant>('member-session/verify', { phone, cccd, ngaySinh }),
    async endSession(sessionToken) {
      await api.post('member-session/end', { sessionToken })
    },
    async listMine(sessionToken) {
      const { items } = await api.post<{ items: MyRetreatListItem[] }>('my-retreats/list', {
        sessionToken,
      })
      return items
    },
    register: ({ sessionToken, retreatId, extraAnswers }) =>
      api.post<RetreatRegistration>('my-retreats/register', {
        sessionToken,
        retreatId,
        extraAnswers,
      }),
    cancel: ({ sessionToken, registrationId }) =>
      api.post<RetreatRegistration>('my-retreats/cancel', { sessionToken, registrationId }),
  }
}

export const d1PublicRetreatRepo: PublicRetreatStore = createD1PublicRetreatRepo()
