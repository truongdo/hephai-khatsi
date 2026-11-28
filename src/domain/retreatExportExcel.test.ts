import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import { parseRoomImportWorkbook } from '#/domain/retreatExportExcel'

function workbookBuffer(rows: unknown[][]): ArrayBuffer {
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Phong')
  const out = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array | number[]
  if (out instanceof ArrayBuffer) return out
  const bytes = out instanceof Uint8Array ? out : Uint8Array.from(out)
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

describe('parseRoomImportWorkbook (R31)', () => {
  it('reads Mã đăng ký / Phòng and clears blank rooms', () => {
    const rows = parseRoomImportWorkbook(
      workbookBuffer([
        ['Mã đăng ký', 'Phòng'],
        ['reg-1', 'A1'],
        ['reg-2', ''],
        ['', 'ignored'],
        ['reg-3', 'B2'],
      ]),
    )
    expect(rows).toEqual([
      { row: 2, registrationId: 'reg-1', room: 'A1' },
      { row: 3, registrationId: 'reg-2', room: null },
      { row: 5, registrationId: 'reg-3', room: 'B2' },
    ])
  })

  it('rejects a file without the required headers', () => {
    expect(() => parseRoomImportWorkbook(workbookBuffer([['A', 'B'], ['1', '2']]))).toThrow()
  })
})
