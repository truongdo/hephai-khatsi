import {
  buildRetreatCertificatePdfInputs,
  renderRetreatCertificatesPdfBlob,
} from '#/components/admin/pdf/certificate/renderRetreatCertificatePdf'
import { downloadBlob } from '#/domain/downloadBlob'
import { m } from '#/paraglide/messages'
import {
  retreatCertificateRepo,
  type RetreatCertificateStore,
} from '#/repositories/retreatCertificateRepo'

/** AC42: a member downloads their own certificate as a single-page PDF. */
export async function downloadMyRetreatCertificate(
  input: { sessionToken: string; registrationId: string },
  deps: { store?: Pick<RetreatCertificateStore, 'myCertificate'> } = {},
): Promise<void> {
  const store = deps.store ?? retreatCertificateRepo
  const certificate = await store.myCertificate(input)
  const inputs = await buildRetreatCertificatePdfInputs([certificate], {
    origin: window.location.origin,
  })
  const blob = await renderRetreatCertificatesPdfBlob(inputs)
  downloadBlob(blob, `${m.retreat_certificate_filename()}-${certificate.number}.pdf`)
}
