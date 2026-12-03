CREATE TABLE admin_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=64),
  admin_identity TEXT NOT NULL,
  credential_version TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL CHECK(last_seen_at>=created_at),
  expires_at INTEGER NOT NULL CHECK(expires_at>created_at)
);
CREATE INDEX admin_sessions_expiry ON admin_sessions(expires_at);
CREATE INDEX admin_sessions_idle ON admin_sessions(last_seen_at);

CREATE TABLE admin_login_limits (
  scope TEXT PRIMARY KEY NOT NULL,
  until_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL CHECK(attempts>0)
);
CREATE INDEX admin_login_expiry ON admin_login_limits(until_at);
