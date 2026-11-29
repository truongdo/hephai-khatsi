import { canManageRetreat } from '#/domain/authz/retreats'
import { canMemberAccessRegistration } from '#/domain/authz/memberSession'
import { DomainError } from '#/domain/errors'
import type { RetreatCertificateRecord } from '#/domain/retreatCertificate'
import { parseCertificateSnapshot } from '#/domain/retreatCertificateSnapshot'
import {
  toCertificateLookupViewModel,
  type RetreatCertificateLookupViewModel,
} from '#/domain/retreatCertificateViewModel'
import type { DataContext } from '../context'
import { stringField, type Body } from '../input'
import { requireMemberSession } from '../memberSession'
import { authorize } from '../records'
import { route, type DataRoute } from '../route'
import { registrationFromRow, type RegistrationRow } from '../rows/registration'
import { retreatFromRow, type RetreatRow } from '../rows/retreat'
import { selectAll, selectFirst } from '../sql'

// Phase 10: certificates (R46–R48, AC40–AC42). The snapshot in `data` is frozen
// at finish and never holds SĐT / CCCD / ngày sinh.

type CertificateRow = {
  number: string
  retreat_id: string
  registration_id: string
  member_id: string
  issued_at: string
  data: string
}

const CERTIFICATE_COLUMNS = 'number, retreat_id, registration_id, member_id, issued_at, data'

function certificateFromRow(row: CertificateRow): RetreatCertificateRecord {
  return {
    number: row.number,
    retreatId: row.retreat_id,
    registrationId: row.registration_id,
    memberId: row.member_id,
    issuedAt: row.issued_at,
    data: JSON.parse(row.data) as Record<string, unknown>,
  }
}

type LookupResult = { found: false } | RetreatCertificateLookupViewModel

/** Public `/cn/$so`: only the fields of the lookup card, a missing number is not an error. */
async function lookup(ctx: DataContext, input: { number: string }): Promise<LookupResult> {
  const row = await selectFirst<CertificateRow>(
    ctx.db,
    `SELECT ${CERTIFICATE_COLUMNS} FROM retreat_certificates WHERE number = ?`,
    [input.number],
  )
  const snapshot = row ? parseCertificateSnapshot(JSON.parse(row.data)) : null
  return snapshot ? toCertificateLookupViewModel(snapshot) : { found: false }
}

async function list(
  ctx: DataContext,
  input: { retreatId: string },
): Promise<{ items: RetreatCertificateRecord[] }> {
  const retreatRow = await selectFirst<RetreatRow>(ctx.db, 'SELECT * FROM retreats WHERE id = ?', [
    input.retreatId,
  ])
  if (!retreatRow) throw new DomainError('NOT_FOUND', 'Retreat not found')
  authorize(canManageRetreat(ctx.caller, retreatFromRow(retreatRow)))

  const rows = await selectAll<CertificateRow>(
    ctx.db,
    `SELECT ${CERTIFICATE_COLUMNS} FROM retreat_certificates WHERE retreat_id = ? ORDER BY number`,
    [input.retreatId],
  )
  return { items: rows.map(certificateFromRow) }
}

/** The member's own certificate with its full snapshot, for the PDF download. */
async function myCertificate(ctx: DataContext, body: Body): Promise<RetreatCertificateRecord> {
  const session = await requireMemberSession(ctx, body)
  const registrationId = stringField(body, 'registrationId')
  const registrationRow = await selectFirst<RegistrationRow>(
    ctx.db,
    'SELECT * FROM retreat_registrations WHERE id = ?',
    [registrationId],
  )
  if (!registrationRow) throw new DomainError('NOT_FOUND', 'Registration not found')
  authorize(canMemberAccessRegistration(session, registrationFromRow(registrationRow)))

  const row = await selectFirst<CertificateRow>(
    ctx.db,
    `SELECT ${CERTIFICATE_COLUMNS} FROM retreat_certificates WHERE registration_id = ?`,
    [registrationId],
  )
  if (!row) throw new DomainError('NOT_FOUND', 'Certificate is not available')
  return certificateFromRow(row)
}

export const retreatCertificatesRoutes: Record<string, DataRoute> = {
  'certificates/lookup': route((body) => ({ number: stringField(body, 'number') }), lookup),
  'certificates/list': route((body) => ({ retreatId: stringField(body, 'retreatId') }), list),
  'my-retreats/certificate': route((body) => body, myCertificate),
}
