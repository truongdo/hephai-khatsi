export const retreatCertificateKeys = {
  all: ['retreat-certificates'] as const,
  lookup: (number: string) => [...retreatCertificateKeys.all, 'lookup', number] as const,
}
