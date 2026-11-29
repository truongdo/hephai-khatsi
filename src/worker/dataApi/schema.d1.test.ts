import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { ORG_UNIT_SEED } from '#/domain/orgUnitSeed'
import {
  auditLog,
  fillerInvite,
  fullMember,
  cancelledRegistration,
  fullTemple,
  heLapRetreat,
  minimalMember,
  minimalTemple,
  pendingSelfRegistration,
  rejectedProxyRegistration,
  retreat,
  retreatInvite,
} from './test/fixtures'
import { auditLogFromRow, auditLogToRow, type AuditLogRow } from './rows/auditLog'
import { inviteFromRow, inviteToRow, type InviteRow } from './rows/invite'
import { memberFromRow, memberToRow, type MemberRow } from './rows/member'
import { orgUnitFromRow, type OrgUnitRow } from './rows/orgUnit'
import {
  registrationFromRow,
  registrationToRow,
  type RegistrationRow,
} from './rows/registration'
import { retreatFromRow, retreatToRow, type RetreatRow } from './rows/retreat'
import {
  templeFromRow,
  templeManagerPhoneRows,
  templeToRow,
  type TempleRow,
} from './rows/temple'
import { clearData, insertStatement as insert } from './test/db'

async function selectById<T>(table: string, id: string): Promise<T> {
  const row = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first<T>()
  if (!row) throw new Error(`${table}/${id} not found`)
  return row
}

beforeEach(clearData)

describe('migrations', () => {
  it('seeds the org units from orgUnitSeed.ts', async () => {
    const { results } = await env.DB.prepare(
      'SELECT * FROM org_units ORDER BY sort_order',
    ).all<OrgUnitRow>()
    expect(results.map(orgUnitFromRow)).toEqual(ORG_UNIT_SEED)
  })
})

describe('rows round-trip through D1', () => {
  it('members', async () => {
    await env.DB.batch([insert('members', memberToRow(minimalMember)), insert('members', memberToRow(fullMember))])
    for (const member of [minimalMember, fullMember]) {
      const row = await selectById<MemberRow & { version: number }>('members', member.id)
      expect(row.version).toBe(1)
      expect(memberFromRow(row)).toEqual(member)
    }
  })

  it('temples and their manager phones', async () => {
    await env.DB.batch([
      insert('temples', templeToRow(fullTemple)),
      ...templeManagerPhoneRows(fullTemple).map((row) => insert('temple_manager_phones', row)),
      insert('temples', templeToRow(minimalTemple)),
    ])
    expect(templeFromRow(await selectById<TempleRow>('temples', fullTemple.id))).toEqual(fullTemple)
    expect(templeFromRow(await selectById<TempleRow>('temples', minimalTemple.id))).toEqual(minimalTemple)

    const { results } = await env.DB.prepare(
      'SELECT temple_id FROM temple_manager_phones WHERE org_unit_id = ? AND phone = ?',
    )
      .bind('gd-i', '0912345678')
      .all<{ temple_id: string }>()
    expect(results).toEqual([{ temple_id: fullTemple.id }])
  })

  it('invites', async () => {
    await env.DB.batch([insert('invites', inviteToRow(fillerInvite)), insert('invites', inviteToRow(retreatInvite))])
    for (const invite of [fillerInvite, retreatInvite]) {
      expect(inviteFromRow(await selectById<InviteRow>('invites', invite.id))).toEqual(invite)
    }
  })

  it('retreats and registrations', async () => {
    await env.DB.batch([
      insert('retreats', retreatToRow(retreat)),
      insert('retreat_registrations', registrationToRow(pendingSelfRegistration)),
      insert('retreat_registrations', registrationToRow(rejectedProxyRegistration)),
      insert('retreat_registrations', registrationToRow(cancelledRegistration)),
    ])
    expect(retreatFromRow(await selectById<RetreatRow>('retreats', retreat.id))).toEqual(retreat)
    for (const registration of [
      pendingSelfRegistration,
      rejectedProxyRegistration,
      cancelledRegistration,
    ]) {
      expect(
        registrationFromRow(await selectById<RegistrationRow>('retreat_registrations', registration.id)),
      ).toEqual(registration)
    }
  })

  it('a he_phai retreat with a NULL org unit', async () => {
    await insert('retreats', retreatToRow(heLapRetreat)).run()
    const row = await selectById<RetreatRow>('retreats', heLapRetreat.id)
    expect(row).toMatchObject({
      org_unit_id: null,
      loai: 'boi_duong_toan_he_phai',
      code: 'hp7c8d',
      start_date: '2026-08-01',
      end_date: '2026-08-07',
      finalized_at: '2026-07-21T00:00:00.000Z',
      finished_at: null,
    })
    expect(retreatFromRow(row)).toEqual(heLapRetreat)
  })

  it('members.tho_gioi_ty_kheo_year', async () => {
    await env.DB.batch([insert('members', memberToRow(fullMember)), insert('members', memberToRow(minimalMember))])
    expect((await selectById<MemberRow>('members', fullMember.id)).tho_gioi_ty_kheo_year).toBe(2001)
    expect((await selectById<MemberRow>('members', minimalMember.id)).tho_gioi_ty_kheo_year).toBeNull()
  })

  it('audit logs with the same id under different parents', async () => {
    await env.DB.batch([
      insert('audit_logs', auditLogToRow({ type: 'members', id: 'old-id' }, auditLog)),
      insert('audit_logs', auditLogToRow({ type: 'members', id: 'new-id' }, auditLog)),
    ])
    const row = await env.DB.prepare(
      'SELECT * FROM audit_logs WHERE parent_type = ? AND parent_id = ?',
    )
      .bind('members', 'new-id')
      .first<AuditLogRow>()
    expect(row && auditLogFromRow(row)).toEqual(auditLog)
  })
})

describe('constraints', () => {
  it('rejects a second member with the same identity', async () => {
    await insert('members', memberToRow(minimalMember)).run()
    await expect(
      insert('members', memberToRow({ ...minimalMember, id: 'other-id' })).run(),
    ).rejects.toThrow(/UNIQUE/)
  })

  it('accepts a member of an org unit outside the seed (Firestore never checked it)', async () => {
    await insert('members', memberToRow({ ...minimalMember, orgUnitId: 'legacy-unit' })).run()
    expect(memberFromRow(await selectById<MemberRow>('members', minimalMember.id)).orgUnitId).toBe('legacy-unit')
  })

  it.each([
    ['members', { ...memberToRow(minimalMember), status: 'archived' }],
    ['invites', { ...inviteToRow(fillerInvite), kind: 'other' }],
    ['retreat_registrations', { ...registrationToRow(pendingSelfRegistration), status: 'nope' }],
    ['retreat_registrations', { ...registrationToRow(pendingSelfRegistration), participation: 'nope' }],
    ['retreats', { ...retreatToRow(retreat), status: 'nope' }],
  ])('rejects an unknown enum value in %s', async (table, row) => {
    await expect(insert(table, row).run()).rejects.toThrow(/CHECK/)
  })

  it('accepts a cancelled registration', async () => {
    await insert('retreat_registrations', registrationToRow(cancelledRegistration)).run()
    expect(
      registrationFromRow(
        await selectById<RegistrationRow>('retreat_registrations', cancelledRegistration.id),
      ).status,
    ).toBe('cancelled')
  })

  it('ties retreats.org_unit_id to the retreat type', async () => {
    await expect(
      insert('retreats', { ...retreatToRow(heLapRetreat), org_unit_id: 'gd-i' }).run(),
    ).rejects.toThrow(/CHECK/)
    await expect(
      insert('retreats', { ...retreatToRow(retreat), org_unit_id: null }).run(),
    ).rejects.toThrow(/CHECK/)
  })

  it('rejects a second retreat with the same code', async () => {
    await insert('retreats', retreatToRow(retreat)).run()
    await expect(
      insert('retreats', retreatToRow({ ...retreat, id: 'retreat-2' })).run(),
    ).rejects.toThrow(/UNIQUE/)
  })

  it('rejects a second registration with the same QR token but allows many without', async () => {
    const withQr = { ...cancelledRegistration, status: 'approved' as const, qrToken: 'qr-1' }
    await insert('retreat_registrations', registrationToRow(withQr)).run()
    await expect(
      insert('retreat_registrations', registrationToRow({ ...withQr, id: 'other-reg' })).run(),
    ).rejects.toThrow(/UNIQUE/)
    await env.DB.batch([
      insert('retreat_registrations', registrationToRow(pendingSelfRegistration)),
      insert('retreat_registrations', registrationToRow(rejectedProxyRegistration)),
    ])
  })

  it('removes manager phone rows with their temple', async () => {
    await env.DB.batch([
      insert('temples', templeToRow(fullTemple)),
      ...templeManagerPhoneRows(fullTemple).map((row) => insert('temple_manager_phones', row)),
    ])
    await env.DB.prepare('DELETE FROM temples WHERE id = ?').bind(fullTemple.id).run()
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM temple_manager_phones').first<number>('n')
    expect(count).toBe(0)
  })
})

describe('retreat lifecycle schema', () => {
  it.each([
    'retreat_org_lists',
    'retreat_sessions',
    'retreat_staff',
    'retreat_attendance',
    'retreat_actions',
    'retreat_certificates',
    'member_retreat_history',
    'member_sessions',
    'verification_attempts',
  ])('has the %s table', async (table) => {
    const { results } = await env.DB.prepare(`SELECT * FROM ${table}`).all()
    expect(results).toEqual([])
  })

  it.each([
    ['retreats', ['retreats_list_filters', 'retreats_updated', 'retreats_org_updated', 'retreats_status_updated', 'retreats_start']],
    ['retreat_registrations', ['retreat_registrations_list', 'retreat_registrations_org_status', 'retreat_registrations_qr']],
    ['retreat_sessions', ['retreat_sessions_retreat']],
    ['retreat_staff', ['retreat_staff_email']],
    ['retreat_attendance', ['retreat_attendance_member']],
    ['retreat_actions', ['retreat_actions_retreat']],
    ['retreat_certificates', ['retreat_certificates_retreat']],
    ['member_retreat_history', ['member_retreat_history_member']],
  ])('indexes %s', async (table, names) => {
    const { results } = await env.DB.prepare(`PRAGMA index_list(${table})`).all<{ name: string }>()
    expect(results.map((index) => index.name)).toEqual(expect.arrayContaining(names))
  })

  it('lists retreats through retreats_list_filters', async () => {
    const { results } = await env.DB.prepare(
      `EXPLAIN QUERY PLAN SELECT id FROM retreats
       WHERE type = ? AND org_unit_id = ? AND loai = ? AND status = ?
       ORDER BY start_date DESC, id`,
    )
      .bind('giao_doan', 'gd-i', 'khac', 'open')
      .all<{ detail: string }>()
    const plan = results.map((step) => step.detail).join('\n')
    expect(plan).toContain('retreats_list_filters')
    expect(plan).not.toMatch(/SCAN retreats/)
  })

  it('keeps one attendance row per session and registration', async () => {
    const attendance = {
      id: 'att-1',
      retreat_id: 'retreat-1',
      session_id: 'session-1',
      registration_id: 'reg-1',
      present: 1,
      method: 'qr',
      recorded_by: 'staff@example.com',
      recorded_at: '2026-08-01T01:00:00.000Z',
    }
    await insert('retreat_attendance', attendance).run()
    await expect(insert('retreat_attendance', { ...attendance, id: 'att-2' }).run()).rejects.toThrow(/UNIQUE/)
    await expect(
      insert('retreat_attendance', { ...attendance, id: 'att-3', session_id: 'session-2', method: 'nope' }).run(),
    ).rejects.toThrow(/CHECK/)
  })
})
