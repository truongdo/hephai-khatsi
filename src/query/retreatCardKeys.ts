export const retreatCardKeys = {
  all: ['retreat-cards'] as const,
  list: (retreatId: string, orgUnitId?: string | null) =>
    [...retreatCardKeys.all, 'list', retreatId, orgUnitId ?? null] as const,
  myCard: (sessionToken: string, registrationId: string) =>
    [...retreatCardKeys.all, 'my', sessionToken, registrationId] as const,
}
