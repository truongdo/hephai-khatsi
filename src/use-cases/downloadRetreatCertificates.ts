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

/** R49: one multi-page PDF with every certificate issued for the retreat. */
export async function downloadRetreatCertificates(
  input: { retreatId: string; retreatCode: string },
  deps: { store?: Pick<RetreatCertificateStore, 'list'> } = {},
): Promise<void> {
  const store = deps.store ?? retreatCertificateRepo
  const { items } = await store.list({ retreatId: input.retreatId })
  if (items.length === 0) throw new Error('No certificates issued')
  const inputs = await buildRetreatCertificatePdfInputs(items, {
    origin: window.location.origin,
  })
  const blob = await renderRetreatCertificatesPdfBlob(inputs)
  downloadBlob(
    blob,
    `${m.retreat_certificate_filename()}-${input.retreatCode || input.retreatId}.pdf`,
  )
}
