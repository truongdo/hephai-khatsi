import {
  canManageRetreats,
  isHePhaiScope,
  type AuthClaims,
} from '#/domain/authClaims'
import { DomainError } from '#/domain/errors'
import {
  validateRetreatFields,
  type Retreat,
  type RetreatType,
  type RetreatWritableFields,
} from '#/domain/retreat'
import { retreatRepo, type RetreatStore } from '#/repositories/retreatRepo'

export async function createRetreat(
  claims: AuthClaims,
  input: {
    type?: RetreatType
    orgUnitId?: string | null
    createdBy: string
    fields: RetreatWritableFields
  },
  store: RetreatStore = retreatRepo,
): Promise<Retreat> {
  if (!canManageRetreats(claims)) {
    throw new DomainError('FORBIDDEN', 'Cannot manage retreats')
  }

  validateRetreatFields(input.fields)

  const type: RetreatType = input.type ?? 'giao_doan'

  if (type === 'he_phai') {
    if (!isHePhaiScope(claims)) {
      throw new DomainError('FORBIDDEN', 'Only hệ phái can create hệ phái retreats')
    }
    if (input.orgUnitId) {
      throw new DomainError('INVALID_INPUT', 'he_phai retreat must not have orgUnitId')
    }
    return store.create({
      type: 'he_phai',
      orgUnitId: null,
      createdBy: input.createdBy,
      fields: input.fields,
    })
  }

  let orgUnitId: string
  if (claims.role === 'giao_doan_admin') {
    if (!claims.orgUnitId) {
      throw new DomainError('FORBIDDEN', 'Missing org unit scope')
    }
    if (input.orgUnitId && input.orgUnitId !== claims.orgUnitId) {
      throw new DomainError('FORBIDDEN', 'Cannot create retreat for other org unit')
    }
    orgUnitId = claims.orgUnitId
  } else {
    if (!input.orgUnitId) {
      throw new DomainError('INVALID_INPUT', 'orgUnitId is required')
    }
    orgUnitId = input.orgUnitId
  }

  return store.create({
    type: 'giao_doan',
    orgUnitId,
    createdBy: input.createdBy,
    fields: input.fields,
  })
}
