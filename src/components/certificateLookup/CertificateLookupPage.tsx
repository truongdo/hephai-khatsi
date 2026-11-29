import { Alert, Card, Group, Loader, Stack, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { m } from '#/paraglide/messages'
import { certificateLookupQuery } from '#/query/retreatCertificateQueries'

function Field({ label, value }: { label: string; value: string }) {
  return (
    <Stack gap={0}>
      <Text size="sm" c="dimmed">
        {label}
      </Text>
      <Text fw={500}>{value}</Text>
    </Stack>
  )
}

/** Public `/cn/$so` (AC41): certificate validity by number, no sign-in. */
export function CertificateLookupPage({ number }: { number: string }) {
  const lookup = useQuery(certificateLookupQuery(number))

  return (
    <Stack gap="md">
      <Title order={2}>{m.retreat_certificate_lookup_title()}</Title>
      {lookup.isPending ? <Loader aria-label="loading" /> : null}
      {lookup.isError ? <Alert color="red">{m.retreat_certificate_lookup_error()}</Alert> : null}
      {lookup.data && !lookup.data.found ? (
        <Alert color="clay">{m.retreat_certificate_lookup_not_found()}</Alert>
      ) : null}
      {lookup.data?.found ? (
        <Card withBorder padding="md" data-slot="certificate-valid">
          <Stack gap="sm">
            <Group>
              <Text fw={700} c="teal">
                {m.retreat_certificate_lookup_valid()}
              </Text>
            </Group>
            <Field label={m.retreat_certificate_lookup_number()} value={lookup.data.number} />
            <Field
              label={m.retreat_certificate_lookup_person()}
              value={lookup.data.danhXungPhapDanh}
            />
            <Field label={m.retreat_certificate_lookup_retreat()} value={lookup.data.retreatName} />
            <Field label={m.retreat_certificate_lookup_dates()} value={lookup.data.dateRange} />
            <Field label={m.retreat_certificate_lookup_issuer()} value={lookup.data.issuer} />
          </Stack>
        </Card>
      ) : null}
    </Stack>
  )
}
