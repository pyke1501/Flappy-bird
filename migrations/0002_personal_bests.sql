CREATE TABLE period_bests (
 period TEXT NOT NULL, start_at INTEGER NOT NULL, player_id TEXT NOT NULL REFERENCES players(id),
 score INTEGER NOT NULL, achieved_at INTEGER NOT NULL,
 PRIMARY KEY(period,start_at,player_id)
);
CREATE INDEX board_order ON period_bests(period,start_at,score DESC,achieved_at,player_id);
CREATE VIEW score_periods AS
 SELECT player_id,score,achieved_at,session_id,verification_status,'all' AS period,0 AS start_at FROM scores
 UNION ALL SELECT player_id,score,achieved_at,session_id,verification_status,'daily',
 ((achieved_at+25200000)/86400000)*86400000-25200000 FROM scores
 UNION ALL SELECT player_id,score,achieved_at,session_id,verification_status,'weekly',
 ((achieved_at+25200000+259200000)/604800000)*604800000-259200000-25200000 FROM scores;
INSERT INTO period_bests
 SELECT period,start_at,player_id,score,achieved_at FROM (
 SELECT *,ROW_NUMBER() OVER(PARTITION BY period,start_at,player_id ORDER BY score DESC,achieved_at,session_id) AS pos
 FROM score_periods WHERE verification_status='verified') WHERE pos=1;
CREATE TRIGGER update_bests AFTER INSERT ON scores WHEN NEW.verification_status='verified' BEGIN
 INSERT INTO period_bests SELECT period,start_at,player_id,score,achieved_at FROM score_periods WHERE session_id=NEW.session_id
 ON CONFLICT(period,start_at,player_id) DO UPDATE SET score=excluded.score,achieved_at=excluded.achieved_at
 WHERE excluded.score>score OR (excluded.score=score AND excluded.achieved_at<achieved_at);
END;
CREATE TRIGGER moderate_bests AFTER UPDATE OF verification_status ON scores BEGIN
 DELETE FROM period_bests WHERE player_id=NEW.player_id;
 INSERT INTO period_bests SELECT period,start_at,player_id,score,achieved_at FROM (
 SELECT *,ROW_NUMBER() OVER(PARTITION BY period,start_at ORDER BY score DESC,achieved_at,session_id) AS pos
 FROM score_periods WHERE player_id=NEW.player_id AND verification_status='verified') WHERE pos=1;
END;
