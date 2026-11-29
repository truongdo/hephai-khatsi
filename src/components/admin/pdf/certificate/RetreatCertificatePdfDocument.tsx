import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { DocumentProps } from '@react-pdf/renderer'
import type { ReactElement } from 'react'
import type { RetreatCertificatePdfViewModel } from '#/domain/retreatCertificateViewModel'
import { MEMBER_PDF_FONT_FAMILY } from '../memberPdfFonts'

export type RetreatCertificatePdfRenderInput = {
  viewModel: RetreatCertificatePdfViewModel
  qrDataUrl: string
  signatureDataUrl: string | null
  sealDataUrl: string | null
}

const styles = StyleSheet.create({
  page: {
    fontFamily: MEMBER_PDF_FONT_FAMILY,
    padding: 28,
  },
  frame: {
    flex: 1,
    borderWidth: 2,
    borderColor: '#8a6d1d',
    paddingVertical: 24,
    paddingHorizontal: 40,
    alignItems: 'center',
  },
  logo: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    borderColor: '#8a6d1d',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  logoText: {
    fontSize: 18,
    fontWeight: 700,
    color: '#8a6d1d',
  },
  orgHeader: {
    fontSize: 10,
    letterSpacing: 1,
    textAlign: 'center',
    marginBottom: 10,
  },
  title: {
    fontSize: 28,
    fontWeight: 700,
    textAlign: 'center',
    marginBottom: 14,
  },
  certify: {
    fontSize: 12,
    marginBottom: 4,
  },
  name: {
    fontSize: 26,
    fontWeight: 700,
    textAlign: 'center',
    marginBottom: 4,
  },
  theDanh: {
    fontSize: 10,
    color: '#666666',
    textAlign: 'center',
    marginBottom: 10,
  },
  completed: {
    fontSize: 12,
    marginBottom: 4,
  },
  retreatName: {
    fontSize: 16,
    fontWeight: 700,
    textAlign: 'center',
    marginBottom: 4,
  },
  dateAndPlace: {
    fontSize: 11,
    textAlign: 'center',
  },
  footer: {
    marginTop: 'auto',
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  qrColumn: {
    alignItems: 'flex-start',
  },
  qr: {
    width: 64,
    height: 64,
    marginBottom: 2,
  },
  number: {
    fontSize: 9,
  },
  signer: {
    alignItems: 'center',
    width: 200,
  },
  signerLabel: {
    fontSize: 11,
    fontWeight: 700,
    textAlign: 'center',
    marginBottom: 4,
  },
  signatureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 64,
  },
  signature: {
    width: 100,
    height: 56,
    objectFit: 'contain',
  },
  seal: {
    width: 64,
    height: 64,
    objectFit: 'contain',
  },
})

function CertificatePage({ item }: { item: RetreatCertificatePdfRenderInput }) {
  const { viewModel, qrDataUrl, signatureDataUrl, sealDataUrl } = item
  return (
    <View style={styles.frame}>
      <View style={styles.logo}>
        <Text style={styles.logoText}>KS</Text>
      </View>
      <Text style={styles.orgHeader}>{viewModel.orgHeader}</Text>
      <Text style={styles.title}>{viewModel.title}</Text>
      <Text style={styles.certify}>{viewModel.certifyLabel}</Text>
      <Text style={styles.name}>{viewModel.danhXungPhapDanh}</Text>
      {viewModel.theDanhLine ? <Text style={styles.theDanh}>{viewModel.theDanhLine}</Text> : null}
      <Text style={styles.completed}>{viewModel.completedLabel}</Text>
      <Text style={styles.retreatName}>{viewModel.retreatName}</Text>
      {viewModel.dateAndPlace ? (
        <Text style={styles.dateAndPlace}>{viewModel.dateAndPlace}</Text>
      ) : null}
      <View style={styles.footer}>
        <View style={styles.qrColumn}>
          <Image src={qrDataUrl} style={styles.qr} />
          <Text style={styles.number}>{`Số: ${viewModel.number}`}</Text>
        </View>
        <View style={styles.signer}>
          <Text style={styles.signerLabel}>{viewModel.signerLabel}</Text>
          {signatureDataUrl || sealDataUrl ? (
            <View style={styles.signatureRow}>
              {signatureDataUrl ? <Image src={signatureDataUrl} style={styles.signature} /> : null}
              {sealDataUrl ? <Image src={sealDataUrl} style={styles.seal} /> : null}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  )
}

export function RetreatCertificatePdfDocument({
  items,
}: {
  items: RetreatCertificatePdfRenderInput[]
}): ReactElement<DocumentProps> {
  return (
    <Document>
      {items.map((item) => (
        <Page key={item.viewModel.number} size="A4" orientation="landscape" style={styles.page}>
          <CertificatePage item={item} />
        </Page>
      ))}
    </Document>
  )
}
