import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  anon,
  gdAdmin,
  hePhaiAdmin,
  hePhaiRetreatDraft,
  kiemSoat,
  memberDraft,
  registrationDraft,
  retreatDraft,
  secretary,
  signedIn,
  templeDraft,
} from '#/domain/authz/testFixtures'
import type { Member, Temple } from '#/domain/types'
import type { Retreat } from '#/domain/retreat'
import type { RetreatRegistration, RegistrationStatus } from '#/domain/retreatRegistration'
import type { ImportRoomsResult, RetreatExportRowsResult } from '#/repositories/retreatExportRepo'
import { memberToRow } from '../rows/member'
import { registrationToRow } from '../rows/registration'
import { retreatToRow } from '../rows/retreat'
import { templeToRow } from '../rows/temple'
import { clearData, insertStatement } from '../test/db'
import { callData, expectDomainError, fullTableScans, queryPlansOf } from '../test/callData'

const HP = 'r-hp-export'
const GD = 'r-gd-export'
const gdIiAdmin = signedIn('gd-ii-admin', { role: 'giao_doan_admin', orgUnitId: 'gd-ii' })

const closedHePhai = (overrides: Partial<Retreat> = {}) =>
  hePhaiRetreatDraft({
    id: HP,
    code: 'hpex',
    status: 'closed',
    name: 'Khoa He Phai',
    extraFields: [{ key: 'arrival', label: 'Ngày đến', kind: 'date', required: false }],
    ...overrides,
  })
const closedGiaoDoan = (overrides: Partial<Retreat> = {}) =>
  retreatDraft({ id: GD, code: 'gdex', status: 'closed', name: 'Khoa Giao Doan', ...overrides })

async function seed(table: string, rows: Record<string, never>[]): Promise<void> {
  if (rows.length === 0) return
  await env.DB.batch(rows.map((row) => insertStatement(table, row)))
}
const seedRetreats = (...retreats: Retreat[]) => seed('retreats', retreats.map(retreatToRow) as never)

let seq = 0

async function registered(
  retreatId: string,
  orgUnitId: string,
  status: RegistrationStatus,
  member: Partial<Member> = {},
  registration: Partial<RetreatRegistration> = {},
): Promise<RetreatRegistration> {
  seq += 1
  const person = memberDraft({
    orgUnitId,
    cccd: String(300000000000 + seq),
    phapDanh: `Phap ${seq}`,
    theDanh: `The ${seq}`,
    ...member,
  })
  const row = registrationDraft({
    retreatId,
    memberId: person.id,
    orgUnitId,
    status,
    ...(status === 'approved' ? { approvedBy: 'hp-admin', approvedAt: '2026-07-21T00:00:00.000Z' } : {}),
    ...registration,
  })
  await seed('members', [memberToRow(person)] as never)
  await seed('retreat_registrations', [registrationToRow(row)] as never)
  return row
}

beforeEach(async () => {
  await clearData()
  seq = 0
})

describe('retreat-exports/rows (R26–R30, AC25)', () => {
  it('returns member CCCD/address fields and scopes giáo đoàn admins to their part', async () => {
    await seedRetreats(closedHePhai())
    const temple: Temple = templeDraft({
      id: 'temple-ex',
      orgUnitId: 'gd-i',
      danhHieu: 'Tinh xa Export',
    })
    await seed('temples', [templeToRow(temple)] as never)
    await registered(
      HP,
      'gd-i',
      'approved',
      {
        currentTempleId: temple.id,
        ngaySinh: '1970-03-12',
        cccd: '079000000001',
        cccdMeta: { ngayCap: '2010-01-01', noiCap: 'CA' },
        diaChiThuongTru: 'Long An',
        giaoPhamHePhai: { rank: 'thuong_toa' },
        thoGioiTyKheoYear: 1990,
        haLap: 34,
        sapXepHaLap: '02|1990-01-01|1990-01-01',
      },
      { room: 'A1', extraAnswers: { arrival: '2027-01-04' } },
    )
    await registered(HP, 'gd-ii', 'approved', { phapDanh: 'Other' })

    const all = await callData<RetreatExportRowsResult>(
      'retreat-exports/rows',
      { retreatId: HP, scope: 'approved_or_official' },
      hePhaiAdmin,
    )
    expect(all.retreat.name).toBe('Khoa He Phai')
    expect(all.rows).toHaveLength(2)
    const first = all.rows.find((row) => row.orgUnitId === 'gd-i')
    expect(first?.member.cccd).toBe('079000000001')
    expect(first?.member.cccdMeta).toEqual({ ngayCap: '2010-01-01', noiCap: 'CA' })
    expect(first?.member.diaChiThuongTru).toBe('Long An')
    expect(first?.member.templeName).toBe('Tinh xa Export')
    expect(first?.extraAnswers.arrival).toBe('2027-01-04')

    const gdOnly = await callData<RetreatExportRowsResult>(
      'retreat-exports/rows',
      { retreatId: HP, scope: 'approved_or_official' },
      gdAdmin,
    )
    expect(gdOnly.rows.map((row) => row.orgUnitId)).toEqual(['gd-i'])

    const otherGd = await callData<RetreatExportRowsResult>(
      'retreat-exports/rows',
      { retreatId: HP, scope: 'approved_or_official' },
      gdIiAdmin,
    )
    expect(otherGd.rows.map((row) => row.orgUnitId)).toEqual(['gd-ii'])
  })

  it('approved_or_official drops pending; all keeps them', async () => {
    await seedRetreats(closedHePhai())
    await registered(HP, 'gd-i', 'approved')
    await registered(HP, 'gd-i', 'pending')
    const approved = await callData<RetreatExportRowsResult>(
      'retreat-exports/rows',
      { retreatId: HP, scope: 'approved_or_official' },
      secretary,
    )
    expect(approved.rows).toHaveLength(1)
    const all = await callData<RetreatExportRowsResult>(
      'retreat-exports/rows',
      { retreatId: HP, scope: 'all' },
      secretary,
    )
    expect(all.rows).toHaveLength(2)
  })

  it('refuses anonymous and kiem_soat', async () => {
    await seedRetreats(closedHePhai())
    await expectDomainError(
      callData('retreat-exports/rows', { retreatId: HP, scope: 'all' }, anon),
      'FORBIDDEN',
    )
    await expectDomainError(
      callData('retreat-exports/rows', { retreatId: HP, scope: 'all' }, kiemSoat),
      'FORBIDDEN',
    )
  })

  it('uses an index (no bare SCAN of retreat_registrations)', async () => {
    await seedRetreats(closedHePhai())
    await registered(HP, 'gd-i', 'approved')
    const plans = await queryPlansOf(
      'retreat-exports/rows',
      { retreatId: HP, scope: 'approved_or_official' },
      hePhaiAdmin,
    )
    expect(fullTableScans(plans)).toEqual([])
    expect(plans.flat().some((line) => /retreat_registrations/.test(line))).toBe(true)
  })
})

describe('registrations/import-rooms (R31, AC26)', () => {
  it('imports valid rooms and reports wrong ids per row without blocking valid ones', async () => {
    await seedRetreats(closedGiaoDoan())
    const a = await registered(GD, 'gd-i', 'approved')
    const b = await registered(GD, 'gd-i', 'approved')
    await registered(GD, 'gd-i', 'pending')

    const result = await callData<ImportRoomsResult>(
      'registrations/import-rooms',
      {
        retreatId: GD,
        rows: [
          { row: 2, id: a.id, room: 'P.101' },
          { row: 3, id: 'missing-id', room: 'X' },
          { row: 4, id: b.id, room: 'P.102' },
        ],
      },
      gdAdmin,
    )
    expect(result.updated.map((row) => row.room).sort()).toEqual(['P.101', 'P.102'])
    expect(result.errors).toEqual([
      { row: 3, id: 'missing-id', code: 'NOT_FOUND', message: 'Registration not found' },
    ])

    const rooms = await env.DB.prepare(
      'SELECT id, room FROM retreat_registrations WHERE retreat_id = ? ORDER BY room',
    )
      .bind(GD)
      .all<{ id: string; room: string | null }>()
    expect(rooms.results?.filter((row) => row.room).map((row) => row.room)).toEqual(['P.101', 'P.102'])
  })

  it('reports INVALID_STATUS for pending without applying that row', async () => {
    await seedRetreats(closedGiaoDoan())
    const pending = await registered(GD, 'gd-i', 'pending')
    const approved = await registered(GD, 'gd-i', 'approved')
    const result = await callData<ImportRoomsResult>(
      'registrations/import-rooms',
      {
        retreatId: GD,
        rows: [
          { row: 2, id: pending.id, room: 'Z' },
          { row: 3, id: approved.id, room: 'OK' },
        ],
      },
      gdAdmin,
    )
    expect(result.updated).toHaveLength(1)
    expect(result.updated[0]?.room).toBe('OK')
    expect(result.errors[0]?.code).toBe('INVALID_STATUS')
  })

  it('forbids another giáo đoàn admin', async () => {
    await seedRetreats(closedHePhai())
    const row = await registered(HP, 'gd-i', 'approved')
    const result = await callData<ImportRoomsResult>(
      'registrations/import-rooms',
      { retreatId: HP, rows: [{ row: 2, id: row.id, room: 'X' }] },
      gdIiAdmin,
    )
    expect(result.updated).toHaveLength(0)
    expect(result.errors[0]?.code).toBe('FORBIDDEN')
  })
})
