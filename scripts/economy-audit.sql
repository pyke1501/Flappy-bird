-- Read-only. Empty result means that all checks below reconciled.
WITH totals AS (
 SELECT player_id,SUM(coins) AS coins,SUM(xp) AS xp,
  -SUM(CASE WHEN kind IN ('SHOP_PURCHASE','COLLECTION_PURCHASE') THEN coins ELSE 0 END) AS spent
  FROM economy_transactions GROUP BY player_id
), adjustments AS (
 SELECT t.id AS id,t.coins+COALESCE(SUM(a.coins),0) AS net_coins,t.xp+COALESCE(SUM(a.xp),0) AS net_xp,
  CASE WHEN s.reversed=1 THEN 0 ELSE t.coins END AS expected_coins,
  CASE WHEN s.reversed=1 THEN 0 ELSE t.xp END AS expected_xp
 FROM economy_transactions t JOIN economy_settlements s USING(session_id)
 LEFT JOIN economy_transactions a ON a.source_id=t.id WHERE t.operation_id IS NULL GROUP BY t.id
), wallet_checks AS MATERIALIZED (
SELECT 'wallet_delta' AS issue,w.player_id AS reference FROM player_wallets w LEFT JOIN totals t USING(player_id)
 WHERE w.balance<>COALESCE(t.coins,0) OR w.total_xp<>COALESCE(t.xp,0)
 OR w.balance<>w.earned-w.revoked-COALESCE(t.spent,0)
UNION ALL SELECT 'missing_wallet',p.id FROM players p LEFT JOIN player_wallets w ON w.player_id=p.id WHERE w.player_id IS NULL
UNION ALL SELECT 'missing_settlement',s.session_id FROM scores s LEFT JOIN economy_legacy_scores old USING(session_id)
 LEFT JOIN economy_settlements e USING(session_id) WHERE old.session_id IS NULL AND e.session_id IS NULL
UNION ALL SELECT 'missing_game_reward',s.session_id FROM economy_settlements s
 LEFT JOIN economy_transactions t ON t.id='game:'||s.session_id WHERE s.score>0 AND t.id IS NULL
), source_checks AS MATERIALIZED (
SELECT 'invalid_source' AS issue,t.id AS reference FROM economy_transactions t LEFT JOIN economy_transactions source ON source.id=t.source_id
 WHERE t.operation_id IS NOT NULL AND (source.id IS NULL OR source.operation_id IS NOT NULL OR source.player_id<>t.player_id OR source.session_id<>t.session_id)
UNION ALL SELECT 'adjustment_delta',id FROM adjustments WHERE net_coins<>expected_coins OR net_xp<>expected_xp
UNION ALL SELECT 'claim_source',id FROM economy_transactions WHERE threshold IS NOT NULL AND session_id IS NULL
UNION ALL SELECT 'duplicate_claim',MIN(id) FROM economy_transactions WHERE threshold IS NOT NULL GROUP BY player_id,kind,threshold HAVING COUNT(*)>1
)
SELECT * FROM wallet_checks UNION ALL SELECT * FROM source_checks;
