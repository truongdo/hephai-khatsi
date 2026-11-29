import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { DEFAULT_RETREAT_CERTIFICATE, DEFAULT_RETREAT_DOI_TUONG, type Retreat } from '#/domain/retreat'
import { fullMember, pendingSelfRegistration, retreat } from '../test/fixtures'
import { memberFromRow, memberToRow, type MemberRow } from './member'
import { registrationFromRow, type RegistrationRow } from './registration'
import { retreatFromRow, type RetreatRow } from './retreat'

const LEGACY_TABLES = ['retreat_registrations', 'retreats']
const LIFECYCLE_TABLES = [
  'retreat_attendance',
  'retreat_certificates',
  'retreat_actions',
  'retreat_staff',
  'retreat_sessions',
  'retreat_org_lists',
  'member_retreat_history',
  'member_sessions',
  'verification_attempts',
]

/** A statement (leading `--` comments aside) that creates or alters the legacy retreat tables. */
const touchesRetreats = (query: string) =>
  /^(CREATE TABLE retreat|ALTER TABLE retreat|CREATE (UNIQUE )?INDEX \w+ ON retreat)/.test(
    query.replace(/^(\s*--.*\n)*\s*/, ''),
  )

async function runAll(queries: string[]): Promise<void> {
  for (const query of queries) await env.DB.prepare(query).run()
}

/** Puts retreats / registrations / members back to their 0003 shape. */
async function rollBackToLegacySchema(): Promise<void> {
  await runAll([...LIFECYCLE_TABLES, ...LEGACY_TABLES].map((table) => `DROP TABLE ${table}`))
  await env.DB.prepare('ALTER TABLE members DROP COLUMN tho_gioi_ty_kheo_year').run()
  const [init, , dataApi] = env.TEST_MIGRATIONS
  await runAll([...init!.queries, ...dataApi!.queries].filter(touchesRetreats))
}

async function applyLifecycleMigration(): Promise<void> {
  const lifecycle = env.TEST_MIGRATIONS.find((migration) => migration.name.includes('retreat_lifecycle'))
  if (!lifecycle) throw new Error('0004_retreat_lifecycle migration not found')
  await runAll(lifecycle.queries)
}

// Legacy rows as the app wrote them before the lifecycle (R7): free-text
// doiTuongThamDu, extra fields without a kind, no loai / code / certificate.
const legacyRetreatData = {
  name: 'Khóa tu hè',
  diaDiem: 'TX Trung Tâm',
  noiDung: 'Thiền',
  doiTuongThamDu: 'Tăng ni',
  thoiGianBatDau: '2026-08-01T00:00:00.000Z',
  thoiGianKetThuc: '2026-08-07T00:00:00.000Z',
  dangKyMoTu: '2026-07-01T00:00:00.000Z',
  dangKyDongLuc: '2026-07-20T00:00:00.000Z',
  extraFields: [{ key: 'size_ao', label: 'Cỡ áo', required: true }],
  quyenDangKy: 'both',
}

describe('legacy data after migration 0004 (R7)', () => {
  it('keeps legacy retreats, registrations and members usable', async () => {
    await rollBackToLegacySchema()

    const { tho_gioi_ty_kheo_year: _year, ...legacyMemberRow } = memberToRow(fullMember)
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO retreats (id, type, org_unit_id, status, created_by, created_at, updated_at, data)
         VALUES (?, 'giao_doan', 'gd-i', 'open', ?, ?, ?, ?)`,
      ).bind(
        retreat.id,
        retreat.createdBy,
        retreat.createdAt,
        retreat.updatedAt,
        JSON.stringify(legacyRetreatData),
      ),
      env.DB.prepare(
        `INSERT INTO retreat_registrations
           (id, retreat_id, member_id, org_unit_id, status, registered_via, created_at, updated_at, data)
         VALUES (?, ?, ?, ?, 'approved', 'self', ?, ?, ?)`,
      ).bind(
        pendingSelfRegistration.id,
        retreat.id,
        pendingSelfRegistration.memberId,
        'gd-i',
        pendingSelfRegistration.createdAt,
        pendingSelfRegistration.updatedAt,
        JSON.stringify({ extraAnswers: { size_ao: 'M' } }),
      ),
      env.DB.prepare(
        `INSERT INTO members (${Object.keys(legacyMemberRow).join(', ')})
         VALUES (${Object.keys(legacyMemberRow).map(() => '?').join(', ')})`,
      ).bind(...Object.values(legacyMemberRow)),
    ])

    await applyLifecycleMigration()

    const retreatRow = await env.DB.prepare('SELECT * FROM retreats WHERE id = ?')
      .bind(retreat.id)
      .first<RetreatRow>()
    expect(retreatRow).toMatchObject({
      type: 'giao_doan',
      org_unit_id: 'gd-i',
      loai: 'khac',
      status: 'open',
      start_date: '2026-08-01',
      end_date: '2026-08-07',
      finalized_at: null,
      finished_at: null,
    })
    expect(retreatRow?.code).toMatch(/^[0-9a-z]{6}$/)

    const migrated: Retreat = retreatFromRow(retreatRow!)
    expect(migrated).toEqual({
      ...retreat,
      code: retreatRow!.code,
      doiTuong: { ...DEFAULT_RETREAT_DOI_TUONG, ghiChu: 'Tăng ni' },
      certificate: DEFAULT_RETREAT_CERTIFICATE,
    })
    expect(migrated).not.toHaveProperty('doiTuongThamDu')

    const registrationRow = await env.DB.prepare('SELECT * FROM retreat_registrations WHERE id = ?')
      .bind(pendingSelfRegistration.id)
      .first<RegistrationRow>()
    expect(registrationFromRow(registrationRow!)).toEqual({
      ...pendingSelfRegistration,
      status: 'approved',
    })

    const memberRow = await env.DB.prepare('SELECT * FROM members WHERE id = ?')
      .bind(fullMember.id)
      .first<MemberRow>()
    expect(memberRow?.tho_gioi_ty_kheo_year).toBe(2001)
    expect(memberFromRow(memberRow!)).toEqual(fullMember)
  })
})
