-- Phase 8: attendance stats / session present counts filter by retreat + session.
CREATE INDEX IF NOT EXISTS retreat_attendance_session
  ON retreat_attendance(retreat_id, session_id);
