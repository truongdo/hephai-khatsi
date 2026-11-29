export const retreatOrgListKeys = {
  all: ['retreatOrgLists'] as const,
  /** Prefix covering list, accepted summary and actions of one retreat. */
  byRetreat: (retreatId: string) => [...retreatOrgListKeys.all, retreatId] as const,
  list: (retreatId: string) => [...retreatOrgListKeys.byRetreat(retreatId), 'list'] as const,
  accepted: (retreatId: string) => [...retreatOrgListKeys.byRetreat(retreatId), 'accepted'] as const,
  actions: (retreatId: string) => [...retreatOrgListKeys.byRetreat(retreatId), 'actions'] as const,
}
