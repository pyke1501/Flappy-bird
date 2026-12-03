CREATE TABLE player_profiles (
 player_id TEXT PRIMARY KEY REFERENCES players(id),
 public_code TEXT NOT NULL UNIQUE DEFAULT ('FB-' || hex(randomblob(12)))
);
CREATE TABLE player_auth_sessions (
 id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
 player_id TEXT NOT NULL REFERENCES players(id),
 credential_hash TEXT NOT NULL UNIQUE,
 created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL, revoked_at INTEGER
);
CREATE INDEX auth_sessions_player ON player_auth_sessions(player_id, revoked_at, expires_at);
CREATE TABLE player_recovery_credentials (
 player_id TEXT PRIMARY KEY REFERENCES players(id),
 recovery_hash TEXT NOT NULL UNIQUE,
 created_at INTEGER NOT NULL
);
CREATE TABLE player_sync_state (
 player_id TEXT PRIMARY KEY REFERENCES players(id),
 revision INTEGER NOT NULL CHECK(revision > 0),
 progress INTEGER NOT NULL CHECK(progress BETWEEN 0 AND 61),
 unlocked TEXT NOT NULL CHECK(json_valid(unlocked)),
 equipment TEXT NOT NULL CHECK(json_valid(equipment)),
 updated_at INTEGER NOT NULL
);
INSERT INTO player_profiles(player_id) SELECT id FROM players;
INSERT INTO player_auth_sessions(player_id, credential_hash, created_at, last_seen_at, expires_at)
 SELECT id, credential_hash, created_at, updated_at, created_at + 31536000000 FROM players;
CREATE TRIGGER foundation_new_player AFTER INSERT ON players BEGIN
 INSERT INTO player_profiles(player_id) VALUES(NEW.id);
 INSERT INTO player_auth_sessions(player_id, credential_hash, created_at, last_seen_at, expires_at)
 VALUES(NEW.id, NEW.credential_hash, NEW.created_at, NEW.created_at, NEW.created_at + 31536000000);
END;
CREATE INDEX scores_profile_history ON scores(player_id, verification_status, achieved_at DESC, session_id DESC);
CREATE INDEX sessions_status_completed ON game_sessions(status, completed_at DESC, id DESC);
CREATE INDEX scores_review ON scores(verification_status, score DESC, achieved_at, session_id);
CREATE TABLE admin_audit_logs (
 id TEXT PRIMARY KEY, actor TEXT NOT NULL,
 action TEXT NOT NULL CHECK(action IN ('ban','unban','rename','hide','restore')),
 target_id TEXT NOT NULL, reason TEXT NOT NULL,
 before_value TEXT NOT NULL, after_value TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX admin_audit_recent ON admin_audit_logs(created_at DESC, id DESC);
CREATE TRIGGER apply_admin_action AFTER INSERT ON admin_audit_logs BEGIN
 UPDATE players SET is_banned=CAST(NEW.after_value AS INTEGER), updated_at=NEW.created_at
 WHERE id=NEW.target_id AND NEW.action IN ('ban','unban');
 UPDATE players SET display_name=NEW.after_value, updated_at=NEW.created_at
 WHERE id=NEW.target_id AND NEW.action='rename';
 UPDATE scores SET verification_status=NEW.after_value
 WHERE session_id=NEW.target_id AND NEW.action IN ('hide','restore');
 DELETE FROM admin_audit_logs WHERE created_at < NEW.created_at - 7776000000;
END;
