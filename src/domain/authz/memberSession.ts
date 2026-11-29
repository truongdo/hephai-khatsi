/** R52: a member session reaches only its own member's registrations. */
export function canMemberAccessRegistration(
  session: { memberId: string },
  registration: { memberId: string },
): boolean {
  return session.memberId === registration.memberId
}
