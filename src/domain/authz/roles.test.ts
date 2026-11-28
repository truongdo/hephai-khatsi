import { describe, expect, it } from 'vitest'
import { canCreateAuditLog, canReadAuditLogs } from './auditLogs'
import { canListDirectory, type Caller, type InviteExists } from './caller'
import { canCreateInvite, canListInvites } from './invites'
import { canCreateMember, canDeleteMember, canUpdateMember } from './members'
import { canWriteOrgUnit } from './orgUnits'
import { canDecideOrgList } from './retreatOrgLists'
import { canEditAttendance, canRecordAttendance } from './retreatAttendance'
import { canMemberAccessRegistration } from './memberSession'
import {
  canActOnOrgPart,
  canCreateRegistration,
  canProxyRegister,
  canReviewRegistration,
} from './registrations'
import {
  canCreateRetreat,
  canDeleteRetreat,
  canListRetreats,
  canManageRetreat,
  canUpdateRetreat,
  canViewRetreat,
} from './retreats'
import { canCreateTemple, canDeleteTemple, canUpdateTemple } from './temples'
import {
  anon,
  auditLogEntry,
  gdAdmin,
  hePhaiAdmin,
  hePhaiRetreatDraft,
  invites,
  kiemSoat,
  legacyAdmin,
  memberDraft,
  memberLocked,
  MEMBER_ID,
  patch,
  registrationDraft,
  retreatDraft,
  secretary,
  signedIn,
  templeDraft,
  templeLocked,
} from './testFixtures'

// One row per caller, one column per action: every role sees the same
// scenarios. "own" is org unit gd-i (the giáo đoàn admin's), "other" is gd-ii.

const ACTIONS = {
  listUnfiltered: (c: Caller) => canListDirectory(c, { orgUnitId: null }),
  listOwnOrg: (c: Caller) => canListDirectory(c, { orgUnitId: 'gd-i' }),
  listOtherOrg: (c: Caller) => canListDirectory(c, { orgUnitId: 'gd-ii' }),
  writeOrgUnit: (c: Caller) => canWriteOrgUnit(c),
  listInvites: (c: Caller) => canListInvites(c),
  createInvite: (c: Caller) =>
    canCreateInvite(c, {
      id: 'new',
      token: 'new',
      createdAt: '2026-01-01T00:00:00.000Z',
      createdBy: c?.uid ?? '',
      kind: 'filler',
      retreatId: null,
      orgUnitId: null,
      disabled: false,
    }),
  createMemberDraftOwnOrg: (c: Caller, i: InviteExists) =>
    canCreateMember(c, memberDraft({ inviteId: null }), i),
  createMemberDraftOtherOrg: (c: Caller, i: InviteExists) =>
    canCreateMember(c, memberDraft({ orgUnitId: 'gd-ii', inviteId: null }), i),
  fillMember: (c: Caller, i: InviteExists) => canCreateMember(c, memberLocked(), i),
  editMemberOwnOrg: (c: Caller, i: InviteExists) => {
    const before = memberDraft({ inviteId: null })
    return canUpdateMember(c, before, patch(before, { phapDanh: 'x' }), i)
  },
  editMemberOtherOrg: (c: Caller, i: InviteExists) => {
    const before = memberDraft({ orgUnitId: 'gd-ii', inviteId: null })
    return canUpdateMember(c, before, patch(before, { phapDanh: 'x' }), i)
  },
  saveAndLockMember: (c: Caller, i: InviteExists) => {
    const before = memberDraft()
    const after = patch(before, {
      phapDanh: 'x',
      status: 'locked',
      lockedAt: '2026-01-02T00:00:00.000Z',
      lockedBy: 'filler',
    })
    return canUpdateMember(c, before, after, i)
  },
  deleteMemberOwnOrg: (c: Caller) => canDeleteMember(c, memberDraft()),
  deleteMemberOtherOrg: (c: Caller) => canDeleteMember(c, memberDraft({ orgUnitId: 'gd-ii' })),
  createTempleDraftOwnOrg: (c: Caller, i: InviteExists) =>
    canCreateTemple(c, templeDraft({ inviteId: null }), i),
  fillTemple: (c: Caller, i: InviteExists) => canCreateTemple(c, templeLocked(), i),
  editTempleOtherOrg: (c: Caller, i: InviteExists) => {
    const before = templeDraft({ orgUnitId: 'gd-ii' })
    return canUpdateTemple(c, before, patch(before, { danhHieu: 'x' }), i)
  },
  moveTempleOrg: (c: Caller, i: InviteExists) => {
    const before = templeDraft()
    return canUpdateTemple(c, before, patch(before, { orgUnitId: 'gd-ii' }), i)
  },
  deleteTempleOwnOrg: (c: Caller) => canDeleteTemple(c, templeDraft()),
  readAuditLogs: (c: Caller) => canReadAuditLogs(c),
  fillerAuditLog: (c: Caller, i: InviteExists) =>
    canCreateAuditLog(
      c,
      memberLocked(),
      auditLogEntry({ actorType: 'filler', actorId: '0912345678' }),
      i,
    ),
  viewHePhaiRetreat: (c: Caller) => canViewRetreat(c, hePhaiRetreatDraft()),
  viewOwnGdRetreat: (c: Caller) => canViewRetreat(c, retreatDraft()),
  viewOtherGdRetreat: (c: Caller) => canViewRetreat(c, retreatDraft({ orgUnitId: 'gd-ii' })),
  listRetreatsUnfiltered: (c: Caller) => canListRetreats(c, { orgUnitId: null }),
  listHePhaiRetreats: (c: Caller) => canListRetreats(c, { orgUnitId: null, type: 'he_phai' }),
  listRetreatsOwnOrg: (c: Caller) => canListRetreats(c, { orgUnitId: 'gd-i' }),
  listRetreatsOtherOrg: (c: Caller) => canListRetreats(c, { orgUnitId: 'gd-ii' }),
  createHePhaiRetreat: (c: Caller) =>
    canCreateRetreat(c, hePhaiRetreatDraft({ createdBy: c?.uid ?? '' })),
  createGdRetreatOwn: (c: Caller) =>
    canCreateRetreat(c, retreatDraft({ createdBy: c?.uid ?? '' })),
  createGdRetreatOther: (c: Caller) =>
    canCreateRetreat(c, retreatDraft({ orgUnitId: 'gd-ii', createdBy: c?.uid ?? '' })),
  manageHePhaiRetreat: (c: Caller) => canManageRetreat(c, hePhaiRetreatDraft()),
  manageOwnGdRetreat: (c: Caller) => canManageRetreat(c, retreatDraft()),
  manageOtherGdRetreat: (c: Caller) => canManageRetreat(c, retreatDraft({ orgUnitId: 'gd-ii' })),
  finalizeOwnGdRetreat: (c: Caller) => {
    const before = retreatDraft({ status: 'closed' })
    return canUpdateRetreat(
      c,
      before,
      patch(before, { status: 'finalized', finalizedAt: '2026-01-02T00:00:00.000Z' }),
    )
  },
  actOnOwnOrgPartHePhai: (c: Caller) => canActOnOrgPart(c, hePhaiRetreatDraft(), 'gd-i'),
  actOnOwnOrgPartGd: (c: Caller) => canActOnOrgPart(c, retreatDraft(), 'gd-i'),
  actOnOtherOrgPart: (c: Caller) => canActOnOrgPart(c, hePhaiRetreatDraft(), 'gd-ii'),
  proxyRegisterMemberOwnOrg: (c: Caller) =>
    canProxyRegister(c, hePhaiRetreatDraft(), { orgUnitId: 'gd-i' }),
  proxyRegisterMemberOtherOrg: (c: Caller) =>
    canProxyRegister(c, hePhaiRetreatDraft(), { orgUnitId: 'gd-ii' }),
  decideOrgListHePhai: (c: Caller) => canDecideOrgList(c, hePhaiRetreatDraft()),
  recordAttendanceAssigned: (c: Caller) =>
    canRecordAttendance(c, retreatDraft(), c?.email ? [c.email] : []),
  recordAttendanceNotAssigned: (c: Caller) =>
    canRecordAttendance(c, retreatDraft(), ['someone-else@test.local']),
  editAttendance: (c: Caller) => canEditAttendance(c, retreatDraft()),
  memberAccessOwnRegistration: () =>
    canMemberAccessRegistration({ memberId: MEMBER_ID }, registrationDraft()),
  memberAccessOtherRegistration: () =>
    canMemberAccessRegistration({ memberId: 'gd-i_tang_other' }, registrationDraft()),
  openRetreatOwnOrg: (c: Caller) => {
    const before = retreatDraft()
    return canUpdateRetreat(c, before, patch(before, { status: 'open' }))
  },
  deleteRetreatOwnOrg: (c: Caller) => canDeleteRetreat(c, retreatDraft()),
  selfRegister: (c: Caller) => canCreateRegistration(c, registrationDraft()),
  proxyRegisterOwnOrg: (c: Caller) =>
    canCreateRegistration(
      c,
      registrationDraft({ registeredVia: 'proxy', registeredBy: c?.uid ?? null }),
    ),
  reviewRegistrationOwnOrg: (c: Caller) => {
    const before = registrationDraft()
    const after = patch(before, {
      status: 'approved',
      approvedBy: c?.uid ?? null,
      approvedAt: '2026-01-02T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    })
    return canReviewRegistration(c, retreatDraft(), before, after)
  },
} satisfies Record<string, (caller: Caller, inviteExists: InviteExists) => boolean>

type Action = keyof typeof ACTIONS
type Expectations = Record<Action, boolean>

/** A member session needs no caller: the own registration is open to everyone. */
const NONE = {
  ...(Object.fromEntries(Object.keys(ACTIONS).map((a) => [a, false])) as Expectations),
  memberAccessOwnRegistration: true,
}

const HE_PHAI_SCOPE: Expectations = {
  listUnfiltered: true,
  listOwnOrg: true,
  listOtherOrg: true,
  writeOrgUnit: false,
  listInvites: true,
  createInvite: true,
  createMemberDraftOwnOrg: true,
  createMemberDraftOtherOrg: true,
  fillMember: false,
  editMemberOwnOrg: true,
  editMemberOtherOrg: true,
  saveAndLockMember: false,
  deleteMemberOwnOrg: true,
  deleteMemberOtherOrg: true,
  createTempleDraftOwnOrg: true,
  fillTemple: false,
  editTempleOtherOrg: true,
  moveTempleOrg: false,
  deleteTempleOwnOrg: true,
  readAuditLogs: true,
  fillerAuditLog: true,
  viewHePhaiRetreat: true,
  viewOwnGdRetreat: true,
  viewOtherGdRetreat: true,
  listRetreatsUnfiltered: true,
  listHePhaiRetreats: true,
  listRetreatsOwnOrg: true,
  listRetreatsOtherOrg: true,
  createHePhaiRetreat: true,
  createGdRetreatOwn: true,
  createGdRetreatOther: true,
  manageHePhaiRetreat: true,
  manageOwnGdRetreat: true,
  manageOtherGdRetreat: true,
  finalizeOwnGdRetreat: true,
  actOnOwnOrgPartHePhai: true,
  actOnOwnOrgPartGd: true,
  actOnOtherOrgPart: true,
  proxyRegisterMemberOwnOrg: true,
  proxyRegisterMemberOtherOrg: true,
  decideOrgListHePhai: true,
  recordAttendanceAssigned: true,
  recordAttendanceNotAssigned: false,
  editAttendance: true,
  memberAccessOwnRegistration: true,
  memberAccessOtherRegistration: false,
  openRetreatOwnOrg: true,
  deleteRetreatOwnOrg: true,
  selfRegister: true,
  proxyRegisterOwnOrg: true,
  reviewRegistrationOwnOrg: true,
}

/** Directory writers create drafts; the filler create shape is accepted for members (rules quirk). */
const HE_PHAI_ADMIN: Expectations = {
  ...HE_PHAI_SCOPE,
  writeOrgUnit: true,
  fillMember: true,
  moveTempleOrg: true,
}

const VISITOR_WITH_INVITE: Expectations = {
  ...NONE,
  fillMember: true,
  saveAndLockMember: true,
  fillTemple: true,
  fillerAuditLog: true,
  selfRegister: true,
}

const ROLES: Array<{ name: string; caller: Caller; inviteExists: InviteExists; expected: Expectations }> = [
  { name: 'he_phai_admin', caller: hePhaiAdmin, inviteExists: invites(), expected: HE_PHAI_ADMIN },
  { name: 'legacy admin:true', caller: legacyAdmin, inviteExists: invites(), expected: HE_PHAI_ADMIN },
  {
    name: 'he_phai_secretary',
    caller: secretary,
    inviteExists: invites(),
    expected: { ...HE_PHAI_SCOPE, fillMember: true },
  },
  {
    name: 'giao_doan_admin (own org gd-i)',
    caller: gdAdmin,
    inviteExists: invites(),
    expected: {
      ...HE_PHAI_SCOPE,
      listUnfiltered: false,
      listOtherOrg: false,
      createMemberDraftOtherOrg: false,
      fillMember: true,
      editMemberOtherOrg: false,
      deleteMemberOtherOrg: false,
      editTempleOtherOrg: false,
      viewOtherGdRetreat: false,
      listRetreatsUnfiltered: false,
      listRetreatsOtherOrg: false,
      createHePhaiRetreat: false,
      createGdRetreatOther: false,
      manageHePhaiRetreat: false,
      manageOtherGdRetreat: false,
      actOnOtherOrgPart: false,
      proxyRegisterMemberOtherOrg: false,
      decideOrgListHePhai: false,
    },
  },
  {
    name: 'giao_doan_admin (other org gd-ii)',
    caller: signedIn('gd-admin-2', { role: 'giao_doan_admin', orgUnitId: 'gd-ii' }),
    inviteExists: invites(),
    expected: {
      ...NONE,
      listOtherOrg: true,
      listInvites: true,
      createInvite: true,
      createMemberDraftOtherOrg: true,
      fillMember: true,
      editMemberOtherOrg: true,
      deleteMemberOtherOrg: true,
      editTempleOtherOrg: true,
      readAuditLogs: true,
      fillerAuditLog: true,
      viewHePhaiRetreat: true,
      viewOtherGdRetreat: true,
      listHePhaiRetreats: true,
      listRetreatsOtherOrg: true,
      createGdRetreatOther: true,
      manageOtherGdRetreat: true,
      actOnOtherOrgPart: true,
      proxyRegisterMemberOtherOrg: true,
      recordAttendanceAssigned: true,
      selfRegister: true,
    },
  },
  {
    name: 'kiem_soat',
    caller: kiemSoat,
    inviteExists: invites(),
    expected: { ...NONE, selfRegister: true, recordAttendanceAssigned: true },
  },
  { name: 'anonymous filler with a valid invite', caller: anon, inviteExists: invites(), expected: VISITOR_WITH_INVITE },
  {
    name: 'anonymous filler without a valid invite',
    caller: anon,
    inviteExists: () => false,
    expected: { ...NONE, selfRegister: true },
  },
  {
    name: 'signed-in user without a staff role',
    caller: signedIn('someone'),
    inviteExists: invites(),
    expected: { ...VISITOR_WITH_INVITE, recordAttendanceAssigned: true },
  },
]

describe.each(ROLES)('$name', ({ caller, inviteExists, expected }) => {
  it.each(Object.keys(ACTIONS) as Action[])('%s', (action) => {
    expect(ACTIONS[action](caller, inviteExists)).toBe(expected[action])
  })
})
