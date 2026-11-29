export const publicRetreatKeys = {
  all: ['public-retreat'] as const,
  open: () => [...publicRetreatKeys.all, 'open'] as const,
  detail: (id: string) => [...publicRetreatKeys.all, 'detail', id] as const,
  mine: (sessionToken: string) => [...publicRetreatKeys.all, 'mine', sessionToken] as const,
}
