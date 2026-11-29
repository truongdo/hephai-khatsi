import type { RetreatAssetKind } from '#/domain/recordFiles'
import { uploadRetreatAssetFile } from '#/photos/photosApiClient'
import { getCurrentUserIdToken } from '#/repositories/authRepo'

/** Uploads the certificate signature / seal image; the path is saved with the retreat form. */
export async function uploadRetreatCertificateAsset(input: {
  retreatId: string
  asset: RetreatAssetKind
  file: File
}): Promise<string> {
  const idToken = await getCurrentUserIdToken()
  if (!idToken) throw new Error('Not signed in')
  const { photoPath } = await uploadRetreatAssetFile({
    retreatId: input.retreatId,
    asset: input.asset,
    bytes: new Uint8Array(await input.file.arrayBuffer()),
    contentType: input.file.type,
    idToken,
  })
  return photoPath
}
