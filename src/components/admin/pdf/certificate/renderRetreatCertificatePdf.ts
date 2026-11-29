import { pdf } from '@react-pdf/renderer'
import { getMemberPhotoDownloadUrl } from '#/components/filler/memberPhotoUrl'
import { toCertificatePdfViewModel } from '#/domain/retreatCertificateViewModel'
import {
  parseCertificateSnapshot,
  type RetreatCertificateSnapshot,
} from '#/domain/retreatCertificateSnapshot'
import { registerMemberPdfFonts } from '../memberPdfFonts'
import { fetchAsDataUrl } from '../card/renderRetreatCardPdf'
import { buildCertificateQrDataUrl } from './buildCertificateQrDataUrl'
import {
  RetreatCertificatePdfDocument,
  type RetreatCertificatePdfRenderInput,
} from './RetreatCertificatePdfDocument'

/** A `retreat_certificates` row: `data` is the frozen snapshot (or its raw JSON object). */
export type RetreatCertificatePdfSource = {
  number: string
  issuedAt: string
  data: RetreatCertificateSnapshot | Record<string, unknown>
}

/** One fetch per distinct path for the whole batch (signature/seal are shared). */
async function loadImageDataUrls(
  paths: readonly (string | null)[],
): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((path): path is string => Boolean(path)))]
  const entries = await Promise.all(
    unique.map(async (path) => {
      const dataUrl = await fetchAsDataUrl(getMemberPhotoDownloadUrl(path))
      if (!dataUrl) throw new Error(`Could not load certificate image: ${path}`)
      return [path, dataUrl] as const
    }),
  )
  return new Map(entries)
}

export async function buildRetreatCertificatePdfInputs(
  certs: readonly RetreatCertificatePdfSource[],
  options: { origin: string },
): Promise<RetreatCertificatePdfRenderInput[]> {
  const snapshots = certs.map((cert) => {
    const snapshot = parseCertificateSnapshot(cert.data)
    if (!snapshot) throw new Error(`Invalid certificate snapshot: ${cert.number}`)
    return { cert, snapshot }
  })
  const images = await loadImageDataUrls(
    snapshots.flatMap(({ snapshot }) => [snapshot.signatureImagePath, snapshot.sealImagePath]),
  )

  return Promise.all(
    snapshots.map(async ({ snapshot }) => {
      const viewModel = toCertificatePdfViewModel(snapshot, { origin: options.origin })
      return {
        viewModel,
        qrDataUrl: await buildCertificateQrDataUrl(viewModel.qrUrl),
        signatureDataUrl: viewModel.signatureImagePath
          ? (images.get(viewModel.signatureImagePath) ?? null)
          : null,
        sealDataUrl: viewModel.sealImagePath
          ? (images.get(viewModel.sealImagePath) ?? null)
          : null,
      }
    }),
  )
}

export async function renderRetreatCertificatesPdfBlob(
  items: RetreatCertificatePdfRenderInput[],
): Promise<Blob> {
  registerMemberPdfFonts()
  return pdf(RetreatCertificatePdfDocument({ items })).toBlob()
}
