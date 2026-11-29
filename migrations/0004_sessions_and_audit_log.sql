-- ============================================================
--  Security: server-side admin sessions + activity (audit) log
-- ============================================================

-- One row per logged-in browser. The cookie token itself is never stored:
-- id = HMAC-SHA256(SESSION_SECRET, token). Deleting a row logs that browser out.
CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen  TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  ip         TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);

-- Who did what, when, from where. Rows are only ever added, never edited.
CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  at         TEXT NOT NULL DEFAULT (datetime('now')),
  action     TEXT NOT NULL,             -- e.g. 'login', 'login_failed', 'bill.create'
  detail     TEXT NOT NULL DEFAULT '',
  ip         TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  session    TEXT NOT NULL DEFAULT ''   -- short session reference
);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log (at);
