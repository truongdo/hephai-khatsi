import type { AttendanceMemberStat } from '#/domain/retreatAttendance'

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .toLowerCase()
}

/** Accent-insensitive match on pháp danh or thế danh; empty text keeps everyone. */
export function filterAttendanceMembers(
  members: readonly AttendanceMemberStat[],
  text: string,
): readonly AttendanceMemberStat[] {
  const needle = fold(text.trim())
  if (!needle) return members
  return members.filter((member) =>
    fold(`${member.phapDanh ?? ''} ${member.theDanh ?? ''}`).includes(needle),
  )
}
