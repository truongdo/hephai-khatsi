-- Phase 3: public member portal indexes.
-- members(phone) for member-session/start|verify without org/sangha.
-- retreat_registrations(member_id, …) for my-retreats/list.
-- retreats(status, start_date, id) for public-retreats/list-open.

CREATE INDEX IF NOT EXISTS members_phone_global ON members(phone);
CREATE INDEX IF NOT EXISTS retreat_registrations_member
  ON retreat_registrations(member_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS retreats_status_start
  ON retreats(status, start_date DESC, id);
