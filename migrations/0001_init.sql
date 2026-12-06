-- TCKR accounts, sessions, state sync, analytics, audit (Cloudflare D1 / SQLite)

CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name            TEXT,
  avatar          TEXT,
  google_sub      TEXT UNIQUE,
  role            TEXT NOT NULL DEFAULT 'user',      -- user | admin
  status          TEXT NOT NULL DEFAULT 'active',    -- active | blocked
  lang            TEXT,
  country         TEXT,
  signup_method   TEXT,                              -- email | google | admin
  analytics_opt   INTEGER NOT NULL DEFAULT 1,        -- product analytics allowed
  marketing_opt   INTEGER NOT NULL DEFAULT 0,        -- marketing emails (opt-in)
  terms_at        INTEGER,                           -- accepted terms + privacy (ms)
  created_at      INTEGER NOT NULL,
  last_login_at   INTEGER,
  last_seen_at    INTEGER,
  login_count     INTEGER NOT NULL DEFAULT 0,
  note            TEXT                               -- admin note
);
CREATE INDEX IF NOT EXISTS users_created ON users(created_at);
CREATE INDEX IF NOT EXISTS users_seen ON users(last_seen_at);

CREATE TABLE IF NOT EXISTS sessions (
  id          TEXT PRIMARY KEY,                      -- sha256(cookie token)
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  seen_at     INTEGER,
  ua          TEXT,
  device      TEXT,
  country     TEXT,
  host        TEXT
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS login_tokens (
  id          TEXT PRIMARY KEY,                      -- sha256(token)
  email       TEXT NOT NULL COLLATE NOCASE,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  used_at     INTEGER,
  ip_hash     TEXT,
  next        TEXT,
  lang        TEXT,
  consent     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS login_tokens_email ON login_tokens(email, created_at);
CREATE INDEX IF NOT EXISTS login_tokens_ip ON login_tokens(ip_hash, created_at);

CREATE TABLE IF NOT EXISTS user_state (
  user_id     TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data        TEXT NOT NULL,                         -- JSON of terminal state
  updated_at  INTEGER NOT NULL,
  bytes       INTEGER NOT NULL DEFAULT 0
);

-- Visit sessions for analytics (one row per browser session; heartbeats update last_at)
CREATE TABLE IF NOT EXISTS visits (
  id          TEXT PRIMARY KEY,
  anon_id     TEXT NOT NULL,
  user_id     TEXT,
  started_at  INTEGER NOT NULL,
  last_at     INTEGER NOT NULL,
  day         TEXT NOT NULL,                         -- YYYY-MM-DD (UTC) of start
  hits        INTEGER NOT NULL DEFAULT 1,
  device      TEXT,
  os          TEXT,
  browser     TEXT,
  country     TEXT,
  lang        TEXT,
  ref         TEXT,
  pwa         INTEGER NOT NULL DEFAULT 0,
  host        TEXT
);
CREATE INDEX IF NOT EXISTS visits_day ON visits(day);
CREATE INDEX IF NOT EXISTS visits_user ON visits(user_id);
CREATE INDEX IF NOT EXISTS visits_anon ON visits(anon_id);

CREATE TABLE IF NOT EXISTS events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ts          INTEGER NOT NULL,
  day         TEXT NOT NULL,
  visit_id    TEXT,
  anon_id     TEXT,
  user_id     TEXT,
  name        TEXT NOT NULL,
  props       TEXT
);
CREATE INDEX IF NOT EXISTS events_day ON events(day, name);
CREATE INDEX IF NOT EXISTS events_user ON events(user_id);

CREATE TABLE IF NOT EXISTS audit (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ts          INTEGER NOT NULL,
  actor_id    TEXT,
  actor_email TEXT,
  action      TEXT NOT NULL,
  target_id   TEXT,
  meta        TEXT
);
CREATE INDEX IF NOT EXISTS audit_ts ON audit(ts);

-- Daily aggregates kept after raw events expire (retention)
CREATE TABLE IF NOT EXISTS daily (
  day         TEXT NOT NULL,
  metric      TEXT NOT NULL,
  value       REAL NOT NULL,
  PRIMARY KEY (day, metric)
);

CREATE TABLE IF NOT EXISTS config (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);
