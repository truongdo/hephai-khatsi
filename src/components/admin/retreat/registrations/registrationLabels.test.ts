import { describe, expect, it } from 'vitest'
import type { RetreatExtraField } from '#/domain/retreat'
import {
  answersSummary,
  memberSubtitle,
  memberTitle,
  shortPhone,
} from './registrationLabels'

const fields: RetreatExtraField[] = [
  { key: 'transport', label: 'Phương tiện', kind: 'short_text', required: false },
  { key: 'arrival', label: 'Ngày đến', kind: 'date', required: false },
  { key: 'stay', label: 'Ở lại', kind: 'boolean', required: false },
  { key: 'count', label: 'Số người', kind: 'number', required: false },
]

describe('shortPhone', () => {
  it('keeps the first four and last three digits', () => {
    expect(shortPhone('0903 123 112')).toBe('0903…112')
  })

  it('leaves a short or missing number as is', () => {
    expect(shortPhone('1234')).toBe('1234')
    expect(shortPhone(null)).toBeNull()
  })
})

describe('memberTitle / memberSubtitle', () => {
  it('shows pháp danh, then thế danh and the short phone below', () => {
    const member = { id: 'm1', phapDanh: 'Giác Minh', theDanh: 'Lê Văn A', dienThoai: '0903123112' }
    expect(memberTitle(member)).toBe('Giác Minh')
    expect(memberSubtitle(member)).toBe('Lê Văn A · 0903…112')
  })

  it('uses thế danh as the title when there is no pháp danh, without repeating it', () => {
    const member = { id: 'm1', phapDanh: null, theDanh: 'Lê Văn A', dienThoai: null }
    expect(memberTitle(member)).toBe('Lê Văn A')
    expect(memberSubtitle(member)).toBe('')
  })

  it('falls back to the id for a profile without names', () => {
    expect(memberTitle({ id: 'm1', phapDanh: null, theDanh: null })).toBe('m1')
  })
})

describe('answersSummary', () => {
  it('lists the answers in field order, formatting dates and booleans', () => {
    expect(
      answersSummary(fields, { stay: true, arrival: '2027-01-04', transport: 'Xe khách', count: 2 }),
    ).toBe('Xe khách · 04/01/2027 · Có · 2')
  })

  it('skips unanswered fields and is empty without answers', () => {
    expect(answersSummary(fields, { transport: '' })).toBe('')
    expect(answersSummary(fields, { stay: false })).toBe('Không')
  })
})
