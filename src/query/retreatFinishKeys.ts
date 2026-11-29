export const retreatFinishKeys = {
  all: ['retreat-finish'] as const,
  preview: (retreatId: string) => [...retreatFinishKeys.all, 'preview', retreatId] as const,
  summary: (retreatId: string) => [...retreatFinishKeys.all, 'summary', retreatId] as const,
  memberHistory: (memberId: string) =>
    [...retreatFinishKeys.all, 'member-history', memberId] as const,
}
