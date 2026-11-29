import { createFileRoute } from '@tanstack/react-router'
import { CertificateLookupPage } from '#/components/certificateLookup/CertificateLookupPage'
import { FillerPageFrame } from '#/components/filler/FillerPageFrame'

export const Route = createFileRoute('/cn/$so')({
  component: CertificateLookupRoute,
})

function CertificateLookupRoute() {
  const { so } = Route.useParams()
  return (
    <FillerPageFrame>
      <CertificateLookupPage number={so} />
    </FillerPageFrame>
  )
}
