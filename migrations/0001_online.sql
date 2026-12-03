CREATE TABLE players (
 id TEXT PRIMARY KEY, display_name TEXT NOT NULL, credential_hash TEXT NOT NULL UNIQUE,
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, is_banned INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE game_sessions (
 id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id), seed INTEGER NOT NULL,
 game_version TEXT NOT NULL, started_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
 completed_at INTEGER, status TEXT NOT NULL DEFAULT 'open', rejection_reason TEXT
);
CREATE INDEX sessions_owner ON game_sessions(player_id, started_at);
CREATE INDEX sessions_expiry ON game_sessions(expires_at);
CREATE TABLE scores (
 session_id TEXT PRIMARY KEY REFERENCES game_sessions(id), player_id TEXT NOT NULL REFERENCES players(id),
 score INTEGER NOT NULL CHECK(score >= 0), duration_ms INTEGER NOT NULL, achieved_at INTEGER NOT NULL,
 verification_status TEXT NOT NULL DEFAULT 'verified'
);
CREATE INDEX scores_period ON scores(verification_status, achieved_at, player_id, score);
CREATE INDEX scores_best ON scores(player_id, verification_status, score DESC, achieved_at);
CREATE TABLE rate_limits (key TEXT PRIMARY KEY, bucket INTEGER NOT NULL, count INTEGER NOT NULL);
CREATE INDEX rate_age ON rate_limits(bucket);
CREATE TRIGGER close_scored_session AFTER INSERT ON scores BEGIN
 UPDATE game_sessions SET completed_at=NEW.achieved_at,status='verified' WHERE id=NEW.session_id;
END;
