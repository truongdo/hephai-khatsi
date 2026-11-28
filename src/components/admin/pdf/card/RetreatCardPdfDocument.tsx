import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { DocumentProps } from '@react-pdf/renderer'
import type { ReactElement } from 'react'
import type { RetreatCardLayout } from '#/domain/retreatCard'
import type { RetreatCardPdfViewModel } from '#/domain/retreatCardPdfViewModel'
import { m } from '#/paraglide/messages'
import { MEMBER_PDF_FONT_FAMILY } from '../memberPdfFonts'

export type RetreatCardPdfRenderInput = {
  viewModel: RetreatCardPdfViewModel
  qrDataUrl: string
  portraitDataUrl: string | null
}

const CM = 28.35

const styles = StyleSheet.create({
  a4Page: {
    fontFamily: MEMBER_PDF_FONT_FAMILY,
    padding: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  badgePage: {
    fontFamily: MEMBER_PDF_FONT_FAMILY,
    width: 9 * CM,
    height: 13 * CM,
    padding: 10,
  },
  a4Card: {
    width: '50%',
    height: '25%',
    padding: 6,
  },
  cardInner: {
    borderWidth: 1,
    borderColor: '#333333',
    height: '100%',
    padding: 8,
    flexDirection: 'row',
  },
  badgeInner: {
    borderWidth: 1,
    borderColor: '#333333',
    height: '100%',
    padding: 10,
    flexDirection: 'column',
  },
  body: {
    flex: 1,
    paddingRight: 6,
  },
  retreatName: {
    fontSize: 9,
    fontWeight: 700,
    marginBottom: 3,
  },
  line: {
    fontSize: 8,
    marginBottom: 2,
  },
  name: {
    fontSize: 10,
    fontWeight: 700,
    marginBottom: 2,
  },
  side: {
    width: 70,
    alignItems: 'center',
  },
  portrait: {
    width: 48,
    height: 64,
    marginBottom: 4,
    objectFit: 'cover',
  },
  qr: {
    width: 56,
    height: 56,
  },
  badgeQr: {
    width: 90,
    height: 90,
    alignSelf: 'center',
    marginTop: 8,
  },
  badgePortrait: {
    width: 64,
    height: 85,
    alignSelf: 'center',
    marginBottom: 6,
    objectFit: 'cover',
  },
})

function CardFields({ view }: { view: RetreatCardPdfViewModel }) {
  return (
    <View style={styles.body}>
      <Text style={styles.retreatName}>{view.retreatName}</Text>
      {view.dateRange ? <Text style={styles.line}>{view.dateRange}</Text> : null}
      {view.diaDiem ? <Text style={styles.line}>{view.diaDiem}</Text> : null}
      <Text style={styles.name}>{view.danhXungPhapDanh || '—'}</Text>
      {view.theDanh ? (
        <Text style={styles.line}>
          {m.retreat_card_label_the_danh()}: {view.theDanh}
        </Text>
      ) : null}
      <Text style={styles.line}>
        {m.retreat_card_label_org()}: {view.orgUnitName}
      </Text>
      <Text style={styles.line}>
        {m.retreat_card_label_room()}: {view.room || m.retreat_card_room_empty()}
      </Text>
    </View>
  )
}

function A4Card({ item }: { item: RetreatCardPdfRenderInput }) {
  return (
    <View style={styles.a4Card} wrap={false}>
      <View style={styles.cardInner}>
        <CardFields view={item.viewModel} />
        <View style={styles.side}>
          {item.portraitDataUrl ? (
            <Image src={item.portraitDataUrl} style={styles.portrait} />
          ) : null}
          <Image src={item.qrDataUrl} style={styles.qr} />
        </View>
      </View>
    </View>
  )
}

function BadgeCard({ item }: { item: RetreatCardPdfRenderInput }) {
  return (
    <View style={styles.badgeInner}>
      {item.portraitDataUrl ? (
        <Image src={item.portraitDataUrl} style={styles.badgePortrait} />
      ) : null}
      <CardFields view={item.viewModel} />
      <Image src={item.qrDataUrl} style={styles.badgeQr} />
    </View>
  )
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const pages: T[][] = []
  for (let i = 0; i < items.length; i += size) pages.push(items.slice(i, i + size))
  return pages
}

export function RetreatCardPdfDocument({
  layout,
  items,
}: {
  layout: RetreatCardLayout
  items: RetreatCardPdfRenderInput[]
}): ReactElement<DocumentProps> {
  if (layout === 'badge_9x13') {
    return (
      <Document>
        {items.map((item, index) => (
          <Page key={index} size={{ width: 9 * CM, height: 13 * CM }} style={styles.badgePage}>
            <BadgeCard item={item} />
          </Page>
        ))}
      </Document>
    )
  }

  const pages = chunk(items, 8)
  return (
    <Document>
      {pages.map((pageItems, pageIndex) => (
        <Page key={pageIndex} size="A4" style={styles.a4Page}>
          {pageItems.map((item, index) => (
            <A4Card key={index} item={item} />
          ))}
        </Page>
      ))}
    </Document>
  )
}
