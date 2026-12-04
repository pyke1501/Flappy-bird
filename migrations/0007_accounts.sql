CREATE TABLE player_accounts (
 player_id TEXT PRIMARY KEY REFERENCES players(id),
 username TEXT NOT NULL COLLATE NOCASE UNIQUE
   CHECK(length(username) BETWEEN 3 AND 24 AND username NOT GLOB '*[^a-z0-9_.]*' AND username COLLATE BINARY=lower(username)),
 password_salt TEXT NOT NULL CHECK(length(password_salt)=32),
 password_hash TEXT NOT NULL CHECK(length(password_hash)=64),
 password_scheme TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 password_changed_at INTEGER NOT NULL,
 last_login_at INTEGER NOT NULL
) STRICT;

CREATE TABLE account_audit_logs (
 id INTEGER PRIMARY KEY,
 player_id TEXT NOT NULL REFERENCES player_accounts(player_id),
 actor TEXT NOT NULL,
 action TEXT NOT NULL,
 reason TEXT,
 created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX account_audit_recent ON account_audit_logs(player_id,id DESC);

CREATE TABLE account_login_failures (
 login_key TEXT PRIMARY KEY,
 player_id TEXT REFERENCES player_accounts(player_id),
 failures INTEGER NOT NULL,
 last_failed_at INTEGER NOT NULL
) STRICT;
CREATE INDEX account_failures_player ON account_login_failures(player_id);

CREATE TABLE account_reset_tickets (
 player_id TEXT PRIMARY KEY REFERENCES player_accounts(player_id),
 token_hash TEXT NOT NULL UNIQUE,
 expires_at INTEGER NOT NULL
) STRICT;

CREATE TRIGGER account_upgrade_sessions AFTER INSERT ON player_accounts BEGIN
 UPDATE player_auth_sessions SET revoked_at=NEW.created_at
   WHERE player_id=NEW.player_id AND revoked_at IS NULL;
 INSERT INTO account_audit_logs(player_id,actor,action,created_at)
   VALUES(NEW.player_id,'player','register',NEW.created_at);
END;

CREATE TRIGGER account_rotate_password AFTER UPDATE OF password_hash ON player_accounts BEGIN
 UPDATE player_auth_sessions SET revoked_at=NEW.password_changed_at
   WHERE player_id=NEW.player_id AND revoked_at IS NULL;
 DELETE FROM player_recovery_credentials WHERE player_id=NEW.player_id;
 DELETE FROM account_reset_tickets WHERE player_id=NEW.player_id;
END;

CREATE TRIGGER account_disallow_guest_recovery_session BEFORE INSERT ON player_auth_sessions
WHEN NEW.expires_at-NEW.created_at>2592000000
 AND EXISTS(SELECT 1 FROM player_accounts WHERE player_id=NEW.player_id)
BEGIN
 SELECT RAISE(ABORT,'registered account requires password authentication');
END;
