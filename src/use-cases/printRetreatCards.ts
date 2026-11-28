import type { RetreatCardLayout } from '#/domain/retreatCard'
import {
  retreatCardRepo,
  type RetreatCardListResult,
  type RetreatCardStore,
} from '#/repositories/retreatCardRepo'

/** Loads the official card rows for the chosen print scope (R34, AC27). */
export async function loadRetreatCardsForPrint(
  input: {
    retreatId: string
    orgUnitId?: string
    registrationIds?: string[]
  },
  deps: { store?: Pick<RetreatCardStore, 'list'> } = {},
): Promise<RetreatCardListResult> {
  const store = deps.store ?? retreatCardRepo
  return store.list(input)
}

export type { RetreatCardLayout }
