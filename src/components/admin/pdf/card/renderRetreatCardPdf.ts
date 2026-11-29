import { pdf } from '@react-pdf/renderer'
import type { RetreatCardLayout } from '#/domain/retreatCard'
import { toRetreatCardPdfViewModel } from '#/domain/retreatCardPdfViewModel'
import type { RetreatCardListResult } from '#/repositories/retreatCardRepo'
import { getMemberPhotoDownloadUrl } from '#/components/filler/memberPhotoUrl'
import { registerMemberPdfFonts } from '../memberPdfFonts'
import { buildCardQrDataUrl } from './buildCardQrDataUrl'
import {
  RetreatCardPdfDocument,
  type RetreatCardPdfRenderInput,
} from './RetreatCardPdfDocument'

export async function fetchAsDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url)
    if (!response.ok) return null
    const blob = await response.blob()
    return await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

export async function buildRetreatCardPdfInputs(
  result: RetreatCardListResult,
): Promise<RetreatCardPdfRenderInput[]> {
  return Promise.all(
    result.items.map(async (attendee) => {
      const viewModel = toRetreatCardPdfViewModel(result.retreat, attendee)
      const qrDataUrl = await buildCardQrDataUrl(attendee.qrToken)
      const portraitDataUrl = viewModel.photoPath
        ? await fetchAsDataUrl(getMemberPhotoDownloadUrl(viewModel.photoPath))
        : null
      return { viewModel, qrDataUrl, portraitDataUrl }
    }),
  )
}

export async function renderRetreatCardsPdfBlob(
  layout: RetreatCardLayout,
  items: RetreatCardPdfRenderInput[],
): Promise<Blob> {
  registerMemberPdfFonts()
  return pdf(RetreatCardPdfDocument({ layout, items })).toBlob()
}

export function downloadRetreatCardsPdf(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
