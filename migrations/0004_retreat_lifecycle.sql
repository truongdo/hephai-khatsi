-- Retreat lifecycle (Epic Quản lý khoá tu): rebuild retreats / registrations
-- (SQLite cannot alter CHECKs), add lifecycle tables, members.tho_gioi_ty_kheo_year.
-- Legacy retreats stay usable as type giao_doan, loai 'khac' (R7).
-- Later phases that need another index add `00<10+phase>_retreat_<slug>.sql`.

-- ---------------------------------------------------------------------------
-- members: year of thọ giới Tỳ-kheo / Tỳ-kheo-ni (from data JSON, then Worker)
-- ---------------------------------------------------------------------------
ALTER TABLE members ADD COLUMN tho_gioi_ty_kheo_year INTEGER;

UPDATE members
SET tho_gioi_ty_kheo_year = CAST(
  substr(
    COALESCE(
      NULLIF(json_extract(data, '$.gioiTyKheo.ngayHePhai'), ''),
      NULLIF(json_extract(data, '$.gioiTyKheo.ngayGh'), ''),
      NULLIF(json_extract(data, '$.gioiTyKheoNi.ngayHePhai'), ''),
      NULLIF(json_extract(data, '$.gioiTyKheoNi.ngayGh'), '')
    ),
    1,
    4
  ) AS INTEGER
)
WHERE COALESCE(
  NULLIF(json_extract(data, '$.gioiTyKheo.ngayHePhai'), ''),
  NULLIF(json_extract(data, '$.gioiTyKheo.ngayGh'), ''),
  NULLIF(json_extract(data, '$.gioiTyKheoNi.ngayHePhai'), ''),
  NULLIF(json_extract(data, '$.gioiTyKheoNi.ngayGh'), '')
) IS NOT NULL
AND length(
  COALESCE(
    NULLIF(json_extract(data, '$.gioiTyKheo.ngayHePhai'), ''),
    NULLIF(json_extract(data, '$.gioiTyKheo.ngayGh'), ''),
    NULLIF(json_extract(data, '$.gioiTyKheoNi.ngayHePhai'), ''),
    NULLIF(json_extract(data, '$.gioiTyKheoNi.ngayGh'), '')
  )
) >= 4;

-- ---------------------------------------------------------------------------
-- retreats: rebuild (new CHECKs, nullable org_unit_id, loai, code, dates, …)
-- ---------------------------------------------------------------------------
CREATE TABLE retreats_new (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('giao_doan', 'he_phai')),
  org_unit_id TEXT, -- NULL iff type = 'he_phai'
  loai TEXT NOT NULL DEFAULT 'khac',
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('draft', 'open', 'closed', 'finalized', 'finished')),
  start_date TEXT, -- YYYY-MM-DD GMT+7
  end_date TEXT,
  finalized_at TEXT,
  finished_at TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  data TEXT NOT NULL,
  CHECK (
    (type = 'he_phai' AND org_unit_id IS NULL)
    OR (type = 'giao_doan' AND org_unit_id IS NOT NULL)
  )
);

INSERT INTO retreats_new (
  id, type, org_unit_id, loai, code, status,
  start_date, end_date, finalized_at, finished_at,
  created_by, created_at, updated_at, version, data
)
SELECT
  id,
  type,
  org_unit_id,
  'khac',
  -- Short unique certificate code (6 hex chars).
  lower(hex(randomblob(3))),
  status,
  -- Calendar dates in GMT+7 (ISO instants from the form are +07:00 bounds).
  CASE
    WHEN json_extract(data, '$.thoiGianBatDau') IS NOT NULL
    THEN date(json_extract(data, '$.thoiGianBatDau'), '+7 hours')
    ELSE NULL
  END,
  CASE
    WHEN json_extract(data, '$.thoiGianKetThuc') IS NOT NULL
    THEN date(json_extract(data, '$.thoiGianKetThuc'), '+7 hours')
    ELSE NULL
  END,
  NULL,
  NULL,
  created_by,
  created_at,
  updated_at,
  version,
  -- Legacy JSON: map doiTuongThamDu → doiTuong.ghiChu; default certificate off;
  -- extraFields without kind → short_text (done in the row mapper on read too).
  json_set(
    json_remove(data, '$.doiTuongThamDu'),
    '$.doiTuong',
    json_object(
      'gioiBo', 'both',
      'minGiaoPham', NULL,
      'minHaLap', NULL,
      'ghiChu', COALESCE(json_extract(data, '$.doiTuongThamDu'), '')
    ),
    '$.loai', 'khac',
    '$.participatingOrgUnitIds', 'all',
    '$.certificate',
    json_object(
      'enabled', json('false'),
      'minRatePct', 80,
      'signerName', '',
      'signatureImagePath', NULL,
      'sealImagePath', NULL
    )
  )
FROM retreats;

DROP TABLE retreats;
ALTER TABLE retreats_new RENAME TO retreats;

-- 5.1 list filters: type / org_unit_id / loai / status, ordered by start_date DESC, id
CREATE INDEX retreats_list_filters ON retreats(type, org_unit_id, loai, status, start_date DESC, id);
-- Existing admin list shape (org + status, updated_at DESC) from 0001/0003.
CREATE INDEX retreats_list ON retreats(org_unit_id, status, updated_at, id);
CREATE INDEX retreats_updated ON retreats(updated_at, id);
CREATE INDEX retreats_org_updated ON retreats(org_unit_id, updated_at, id);
CREATE INDEX retreats_status_updated ON retreats(status, updated_at, id);
CREATE INDEX retreats_start ON retreats(start_date DESC, id);

-- ---------------------------------------------------------------------------
-- retreat_registrations: rebuild (cancelled status, participation, room, QR…)
-- ---------------------------------------------------------------------------
CREATE TABLE retreat_registrations_new (
  id TEXT PRIMARY KEY,
  retreat_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  org_unit_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  registered_via TEXT NOT NULL CHECK (registered_via IN ('self', 'proxy')),
  registered_by TEXT,
  approved_by TEXT,
  approved_at TEXT,
  rejection_reason TEXT,
  participation TEXT CHECK (participation IN ('official', 'not_official', 'withdrawn', 'completed', 'not_passed')),
  room TEXT,
  qr_token TEXT,
  withdraw_reason TEXT,
  cancelled_by TEXT,
  cancelled_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  data TEXT NOT NULL
);

INSERT INTO retreat_registrations_new (
  id, retreat_id, member_id, org_unit_id, status, registered_via, registered_by,
  approved_by, approved_at, rejection_reason,
  participation, room, qr_token, withdraw_reason, cancelled_by, cancelled_at,
  created_at, updated_at, version, data
)
SELECT
  id, retreat_id, member_id, org_unit_id, status, registered_via, registered_by,
  approved_by, approved_at, rejection_reason,
  NULL, NULL, NULL, NULL, NULL, NULL,
  created_at, updated_at, version, data
FROM retreat_registrations;

DROP TABLE retreat_registrations;
ALTER TABLE retreat_registrations_new RENAME TO retreat_registrations;

CREATE INDEX retreat_registrations_list ON retreat_registrations(retreat_id, created_at DESC, id);
CREATE INDEX retreat_registrations_org_status ON retreat_registrations(retreat_id, org_unit_id, status);
CREATE UNIQUE INDEX retreat_registrations_qr
  ON retreat_registrations(qr_token) WHERE qr_token IS NOT NULL;

-- ---------------------------------------------------------------------------
-- New tables
-- ---------------------------------------------------------------------------
CREATE TABLE retreat_org_lists (
  retreat_id TEXT NOT NULL,
  org_unit_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('chua_gui', 'da_gui', 'da_nhan', 'da_tra_lai')),
  sent_by TEXT,
  sent_at TEXT,
  approved_count INTEGER,
  return_note TEXT,
  decided_by TEXT,
  decided_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (retreat_id, org_unit_id)
);

CREATE TABLE retreat_sessions (
  id TEXT PRIMARY KEY,
  retreat_id TEXT NOT NULL,
  date TEXT NOT NULL,
  buoi TEXT NOT NULL CHECK (buoi IN ('sang', 'chieu', 'toi', 'khac')),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  noi_dung TEXT,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX retreat_sessions_retreat ON retreat_sessions(retreat_id, date, start_time);

CREATE TABLE retreat_staff (
  retreat_id TEXT NOT NULL,
  email TEXT NOT NULL,
  added_by TEXT NOT NULL,
  added_at TEXT NOT NULL,
  PRIMARY KEY (retreat_id, email)
);
CREATE INDEX retreat_staff_email ON retreat_staff(email);

CREATE TABLE retreat_attendance (
  id TEXT PRIMARY KEY,
  retreat_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  registration_id TEXT NOT NULL,
  present INTEGER NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('qr', 'name', 'manual')),
  recorded_by TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  UNIQUE (session_id, registration_id)
);
CREATE INDEX retreat_attendance_member ON retreat_attendance(retreat_id, registration_id);

CREATE TABLE retreat_actions (
  id TEXT PRIMARY KEY,
  retreat_id TEXT NOT NULL,
  org_unit_id TEXT,
  action TEXT NOT NULL CHECK (action IN (
    'send', 'accept', 'return', 'finalize', 'withdraw',
    'reissue_qr', 'attendance_edit', 'finish', 'cancel_registration'
  )),
  actor TEXT NOT NULL,
  at TEXT NOT NULL,
  note TEXT,
  data TEXT
);
CREATE INDEX retreat_actions_retreat ON retreat_actions(retreat_id, at DESC);

CREATE TABLE retreat_certificates (
  number TEXT PRIMARY KEY,
  retreat_id TEXT NOT NULL,
  registration_id TEXT NOT NULL UNIQUE,
  member_id TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX retreat_certificates_retreat ON retreat_certificates(retreat_id, number);

CREATE TABLE member_retreat_history (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  retreat_id TEXT NOT NULL,
  type TEXT NOT NULL,
  loai TEXT NOT NULL,
  name TEXT NOT NULL,
  start_date TEXT,
  end_date TEXT,
  rate REAL,
  certificate_number TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (member_id, retreat_id)
);
CREATE INDEX member_retreat_history_member ON member_retreat_history(member_id, start_date DESC);

CREATE TABLE member_sessions (
  token_hash TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE verification_attempts (
  key TEXT PRIMARY KEY,
  failures INTEGER NOT NULL DEFAULT 0,
  window_started_at TEXT NOT NULL,
  blocked_until TEXT
);
