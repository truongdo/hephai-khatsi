/** R46: `KT-<year>-<code>-<0001>`. */
export function certificateNumber(year: number, retreatCode: string, seq: number): string {
  const padded = String(seq).padStart(4, '0')
  return `KT-${year}-${retreatCode}-${padded}`
}
