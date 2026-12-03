-- Activation is the migration transaction boundary. Every subsequent verified
-- score INSERT fires the settlement trigger, even from a v1.1.1 Worker.
CREATE TABLE economy_rules (
 version TEXT PRIMARY KEY, activated_at INTEGER NOT NULL, coins_per_score INTEGER NOT NULL,
 base_xp INTEGER NOT NULL, xp_per_score INTEGER NOT NULL, best_bonus INTEGER NOT NULL,
 level_coin_factor INTEGER NOT NULL, daily_base_coin_cap INTEGER CHECK(daily_base_coin_cap>=0),
 legacy_coin_cap INTEGER NOT NULL, legacy_xp_cap INTEGER NOT NULL
);
INSERT INTO economy_rules VALUES('1.2',unixepoch()*1000,1,5,2,20,10,NULL,5000,10000);
CREATE TABLE economy_milestones(kind TEXT NOT NULL, threshold INTEGER NOT NULL, coins INTEGER NOT NULL, PRIMARY KEY(kind,threshold));
INSERT INTO economy_milestones VALUES
 ('score',10,30),('score',25,75),('score',50,150),('score',100,300),('score',200,600),
 ('level',10,100),('level',20,250),('level',30,500),('level',50,1000),('level',75,2500),('level',100,5000);

CREATE TABLE player_wallets(
 player_id TEXT PRIMARY KEY REFERENCES players(id), balance INTEGER NOT NULL DEFAULT 0,
 total_xp INTEGER NOT NULL DEFAULT 0, earned INTEGER NOT NULL DEFAULT 0, revoked INTEGER NOT NULL DEFAULT 0,
 highest_score INTEGER NOT NULL DEFAULT 0, highest_level INTEGER NOT NULL DEFAULT 1,
 revision INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL DEFAULT 0,
 CHECK(balance BETWEEN 0 AND 9007199254740991 AND total_xp BETWEEN 0 AND 9007199254740991),
 CHECK(earned BETWEEN 0 AND 9007199254740991 AND revoked BETWEEN 0 AND 9007199254740991)
) STRICT;
CREATE INDEX economy_rich ON player_wallets(balance DESC,player_id);
CREATE INDEX economy_experienced ON player_wallets(total_xp DESC,player_id);
CREATE VIEW economy_wallet AS SELECT *,CAST((sqrt(9+4*(total_xp/25))-1)/2 AS INTEGER) AS level FROM player_wallets;
INSERT INTO player_wallets(player_id) SELECT id FROM players;
CREATE TRIGGER economy_new_wallet AFTER INSERT ON players BEGIN
 INSERT INTO player_wallets(player_id) VALUES(NEW.id);
END;

CREATE TABLE economy_settlements(
 sequence INTEGER PRIMARY KEY, session_id TEXT NOT NULL UNIQUE REFERENCES scores(session_id), player_id TEXT NOT NULL REFERENCES players(id),
 score INTEGER NOT NULL, previous_level INTEGER NOT NULL, new_level INTEGER NOT NULL, created_at INTEGER NOT NULL,
 rules_version TEXT NOT NULL DEFAULT '1.2', reversed INTEGER NOT NULL DEFAULT 0 CHECK(reversed IN(0,1)),
 retries INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX economy_settlement_owner ON economy_settlements(player_id,created_at DESC);
CREATE INDEX economy_positive_order ON economy_settlements(player_id,sequence) WHERE score>0;
CREATE TABLE economy_operations(
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES economy_settlements(session_id),
 action TEXT NOT NULL CHECK(action IN('revoke','restore')), actor TEXT NOT NULL, reason TEXT NOT NULL,
 revision INTEGER NOT NULL, before_coins INTEGER NOT NULL, before_xp INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX economy_operation_session ON economy_operations(session_id,created_at DESC);
CREATE TABLE economy_transactions(
 id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES player_wallets(player_id),
 session_id TEXT REFERENCES economy_settlements(session_id), kind TEXT NOT NULL,
 coins INTEGER NOT NULL, xp INTEGER NOT NULL, threshold INTEGER,
 source_id TEXT REFERENCES economy_transactions(id), operation_id TEXT REFERENCES economy_operations(id),
 created_at INTEGER NOT NULL, rules_version TEXT NOT NULL DEFAULT '1.2',
 UNIQUE(operation_id,source_id)
) STRICT;
CREATE INDEX economy_tx_owner ON economy_transactions(player_id,created_at DESC,id DESC);
CREATE INDEX economy_tx_session ON economy_transactions(session_id,kind);
CREATE INDEX economy_tx_time ON economy_transactions(created_at,kind);
CREATE INDEX economy_tx_source ON economy_transactions(source_id);
CREATE UNIQUE INDEX economy_once ON economy_transactions(player_id,kind,threshold) WHERE threshold IS NOT NULL;
CREATE TRIGGER economy_immutable_update BEFORE UPDATE ON economy_transactions BEGIN SELECT RAISE(ABORT,'immutable ledger'); END;
CREATE TRIGGER economy_immutable_delete BEFORE DELETE ON economy_transactions BEGIN SELECT RAISE(ABORT,'immutable ledger'); END;
CREATE TRIGGER economy_post AFTER INSERT ON economy_transactions BEGIN
 UPDATE player_wallets SET balance=balance+NEW.coins,total_xp=total_xp+NEW.xp,
 earned=earned+CASE WHEN NEW.operation_id IS NULL THEN NEW.coins ELSE 0 END,
 revoked=revoked-CASE WHEN NEW.operation_id IS NOT NULL THEN NEW.coins ELSE 0 END,
 revision=revision+1,updated_at=MAX(updated_at,NEW.created_at) WHERE player_id=NEW.player_id;
END;

CREATE TABLE economy_legacy(player_id TEXT PRIMARY KEY REFERENCES player_wallets(player_id),
 eligible_score INTEGER NOT NULL, best INTEGER NOT NULL);
-- Exact membership at activation also distinguishes pre-cutover hidden scores
-- from later missing settlements in the reconciliation report.
CREATE TABLE economy_legacy_scores(session_id TEXT PRIMARY KEY REFERENCES scores(session_id),eligible INTEGER NOT NULL);
INSERT INTO economy_legacy_scores SELECT session_id,verification_status='verified' FROM scores;
INSERT INTO economy_legacy SELECT player_id,SUM(score),MAX(score) FROM scores
 WHERE verification_status='verified' GROUP BY player_id HAVING SUM(score)>0;
INSERT INTO economy_transactions(id,player_id,kind,coins,xp,created_at)
 SELECT 'legacy:'||player_id,player_id,'LEGACY_GRANT',MIN(eligible_score,legacy_coin_cap),
 MIN(eligible_score*xp_per_score,legacy_xp_cap),activated_at FROM economy_legacy CROSS JOIN economy_rules WHERE 1
 ON CONFLICT(id) DO NOTHING;
UPDATE player_wallets SET highest_level=(SELECT level FROM economy_wallet w WHERE w.player_id=player_wallets.player_id),
 highest_score=(SELECT best FROM economy_legacy l WHERE l.player_id=player_wallets.player_id)
 WHERE player_id IN(SELECT player_id FROM economy_legacy);

CREATE TRIGGER economy_settle AFTER INSERT ON scores WHEN NEW.verification_status='verified' BEGIN
 SELECT CASE WHEN (SELECT is_banned FROM players WHERE id=NEW.player_id)<>0 THEN RAISE(ABORT,'player banned') END;
 INSERT INTO economy_settlements(session_id,player_id,score,previous_level,new_level,created_at)
 SELECT NEW.session_id,player_id,NEW.score,level,level,NEW.achieved_at FROM economy_wallet WHERE player_id=NEW.player_id;
 INSERT INTO economy_transactions(id,player_id,session_id,kind,coins,xp,created_at)
 SELECT 'game:'||NEW.session_id,NEW.player_id,NEW.session_id,'GAME_REWARD',
 CASE WHEN daily_base_coin_cap IS NULL THEN NEW.score*coins_per_score ELSE
 MIN(NEW.score*coins_per_score,MAX(0,daily_base_coin_cap-COALESCE((SELECT SUM(coins) FROM economy_transactions
 WHERE player_id=NEW.player_id AND kind='GAME_REWARD' AND created_at>=((NEW.achieved_at+25200000)/86400000)*86400000-25200000
 AND created_at<((NEW.achieved_at+25200000)/86400000+1)*86400000-25200000),0))) END,
 base_xp+NEW.score*xp_per_score,NEW.achieved_at FROM economy_rules WHERE NEW.score>0;
 INSERT INTO economy_transactions(id,player_id,session_id,kind,coins,xp,created_at)
 SELECT 'best:'||NEW.session_id,NEW.player_id,NEW.session_id,'PERSONAL_BEST_REWARD',best_bonus,0,NEW.achieved_at
 FROM economy_rules JOIN player_wallets ON player_id=NEW.player_id WHERE NEW.score>highest_score;
 INSERT INTO economy_transactions(id,player_id,session_id,kind,coins,xp,threshold,created_at)
 SELECT 'score:'||NEW.player_id||':'||threshold,NEW.player_id,NEW.session_id,'SCORE_MILESTONE',coins,0,threshold,NEW.achieved_at
 FROM economy_milestones JOIN player_wallets ON player_id=NEW.player_id WHERE kind='score' AND threshold>highest_score AND threshold<=NEW.score;
 INSERT INTO economy_transactions(id,player_id,session_id,kind,coins,xp,threshold,created_at)
 WITH RECURSIVE levels(n,maximum) AS (
 SELECT highest_level+1,level FROM economy_wallet WHERE player_id=NEW.player_id AND highest_level<level
 UNION ALL SELECT n+1,maximum FROM levels WHERE n<maximum)
 SELECT 'level:'||NEW.player_id||':'||n,NEW.player_id,NEW.session_id,'LEVEL_UP_REWARD',level_coin_factor*n,0,n,NEW.achieved_at
 FROM levels CROSS JOIN economy_rules;
 INSERT INTO economy_transactions(id,player_id,session_id,kind,coins,xp,threshold,created_at)
 SELECT 'level-milestone:'||NEW.player_id||':'||threshold,NEW.player_id,NEW.session_id,'LEVEL_MILESTONE',coins,0,threshold,NEW.achieved_at
 FROM economy_milestones JOIN economy_wallet ON player_id=NEW.player_id WHERE kind='level' AND threshold>highest_level AND threshold<=level;
 UPDATE economy_settlements SET new_level=(SELECT level FROM economy_wallet WHERE player_id=NEW.player_id) WHERE session_id=NEW.session_id;
 UPDATE player_wallets SET highest_score=MAX(highest_score,NEW.score),
 highest_level=MAX(highest_level,(SELECT new_level FROM economy_settlements WHERE session_id=NEW.session_id))
 WHERE player_id=NEW.player_id;
END;

-- Only the most recent positive settlement is automatically adjustable. Later
-- positive runs may independently justify claims or depend on XP from this run.
CREATE TRIGGER economy_adjust AFTER INSERT ON economy_operations BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM economy_settlements s JOIN player_wallets w USING(player_id)
   WHERE s.session_id=NEW.session_id AND s.score>0 AND w.revision=NEW.revision
   AND s.reversed=(NEW.action='restore') AND NOT EXISTS(SELECT 1 FROM economy_settlements later
     WHERE later.player_id=s.player_id AND later.rowid>s.rowid AND later.score>0))
 THEN RAISE(ABORT,'economy revision or dependency conflict') END;
 INSERT INTO economy_transactions(id,player_id,session_id,kind,coins,xp,source_id,operation_id,created_at)
 SELECT NEW.id||':'||id,player_id,session_id,
 CASE NEW.action WHEN 'restore' THEN 'REWARD_RESTORE' ELSE 'REWARD_REVERSAL' END,
 CASE NEW.action WHEN 'restore' THEN coins ELSE -coins END,
 CASE NEW.action WHEN 'restore' THEN xp ELSE -xp END,id,NEW.id,NEW.created_at
 FROM economy_transactions WHERE session_id=NEW.session_id AND operation_id IS NULL;
 UPDATE economy_settlements SET reversed=(NEW.action='revoke') WHERE session_id=NEW.session_id;
END;
