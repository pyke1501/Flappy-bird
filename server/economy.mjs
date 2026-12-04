const economyTitles = [
  [1,"hatchling","Chim non"],[5,"young_flyer","Chim tập bay"],[10,"trainee_pilot","Phi công tập sự"],
  [20,"professional_pilot","Phi công chuyên nghiệp"],[30,"sky_master","Bậc thầy bầu trời"],
  [50,"sky_king","Vua bầu trời"],[75,"legend","Huyền thoại"],[100,"immortal","Bất tử"]
];
function economyTitle(level) {
  const [,titleId,titleName]=economyTitles.findLast(([minimum])=>minimum<=level);
  return {level,titleId,titleName};
}
function walletSummary(w) {
  const level=w.level;
  const levelStartXp=25*(level-1)*(level+2);
  const nextLevelXp=100+50*(level-1);
  const currentLevelXp=w.total_xp-levelStartXp;
  return {...economyTitle(level),balance:w.balance,totalXp:w.total_xp,
    lifetimeEarned:w.earned,lifetimeRevoked:w.revoked,lifetimeSpent:w.spent ?? 0,revision:w.revision,updatedAt:w.updated_at,
    levelStartXp,currentLevelXp,nextLevelXp,remainingXp:nextLevelXp-currentLevelXp,
    progressPercent:100*currentLevelXp/nextLevelXp};
}
async function wallet(db,id) {
  const row=await db.prepare(`SELECT w.*,l.eligible_score, grant_tx.coins AS legacyCoins,grant_tx.xp AS legacyXp
    FROM economy_wallet w LEFT JOIN economy_legacy l USING(player_id)
    LEFT JOIN economy_transactions grant_tx ON grant_tx.id='legacy:'||w.player_id WHERE w.player_id=?`).bind(id).first();
  check(row,404,"Không tìm thấy ví");
  return {...walletSummary(row),legacy:row.eligible_score ? {coins:row.legacyCoins,xp:row.legacyXp,score:row.eligible_score}:null};
}
async function publicEconomyRules(db) {
  const [rules,milestones]=await db.batch([db.prepare("SELECT * FROM economy_rules"),db.prepare("SELECT * FROM economy_milestones ORDER BY kind,threshold")]);
  return {...rules.results[0],milestones:milestones.results,titles:economyTitles};
}
async function economyHistory(db,id,url) {
  const page=pageNumber(url), kind=url.searchParams.get("kind"), asset=url.searchParams.get("asset");
  const since=Number(url.searchParams.get("since") || 0);
  check(Number.isSafeInteger(since) && since>=0,400,"Thời điểm không hợp lệ");
  const where=["created_at>=?"], args=[since];
  if (id) {where.push("player_id=?"); args.push(id);}
  if (kind) {where.push("kind=?");args.push(kind);}
  if(asset==="rewards") where.push("operation_id IS NULL AND kind NOT IN ('SHOP_PURCHASE','COLLECTION_PURCHASE')");
  else if(asset==="purchases") where.push("kind IN ('SHOP_PURCHASE','COLLECTION_PURCHASE')");
  else if(asset==="adjustments") where.push("operation_id IS NOT NULL");
  else if (asset) {check(["coins","xp"].includes(asset),400,"Bộ lọc không hợp lệ");where.push(asset+"<>0");}
  const {results}=await db.prepare("SELECT id,player_id,session_id,kind,coins,xp,threshold,source_id,rules_version,created_at FROM economy_transactions WHERE "+
    where.join(" AND ")+" ORDER BY created_at DESC,id DESC LIMIT 21 OFFSET ?").bind(...args,(page-1)*20).all();
  return {rows:results.slice(0,20),hasMore:results.length>20 && page<500,page};
}
async function settlement(db,playerId,sessionId) {
  const [sessions,entries]=await db.batch([
    db.prepare("SELECT * FROM economy_settlements WHERE player_id=? AND session_id=?").bind(playerId,sessionId),
    db.prepare("SELECT kind,coins,xp,threshold FROM economy_transactions WHERE player_id=? AND session_id=? AND operation_id IS NULL ORDER BY rowid").bind(playerId,sessionId)
  ]);
  const row=sessions.results[0];check(row,404,"Không tìm thấy phần thưởng");
  return {settlementId:sessionId,score:row.score,rulesVersion:row.rules_version,previousLevel:row.previous_level,newLevel:row.new_level,
    reversed:Boolean(row.reversed),entries:entries.results,totalCoins:entries.results.reduce((sum,r)=>sum+r.coins,0),
    xp:entries.results.reduce((sum,r)=>sum+r.xp,0)};
}
async function economyApi(db,id,url) {
  const path=url.pathname.slice("/api/economy/".length);
  if(path==="me") return json(await wallet(db,id));
  if(path==="transactions") return json(await economyHistory(db,id,url));
  if(path==="rules") return json(await publicEconomyRules(db));
  if(path.startsWith("settlements/")) return json(await settlement(db,id,path.slice(12)));
  throw new ApiError(404,"Không tìm thấy API");
}

async function adjustmentPreview(db,id) {
  const row=await db.prepare(`SELECT s.*,w.revision,w.balance,w.total_xp,
    EXISTS(SELECT 1 FROM economy_settlements later WHERE later.player_id=s.player_id AND later.score>0 AND later.rowid>s.rowid) AS dependent
    FROM economy_settlements s JOIN player_wallets w USING(player_id) WHERE session_id=?`).bind(id).first();
  check(row,404,"Không tìm thấy lượt chơi");
  const reward=await settlement(db,row.player_id,id);
  const sign=row.reversed ? 1 : -1;
  const afterXp=row.total_xp+sign*reward.xp;
  const afterLevel=(await db.prepare("SELECT CAST((sqrt(9+4*(?/25))-1)/2 AS INTEGER) AS level").bind(afterXp).first()).level;
  return {...reward,action:row.reversed?"restore":"revoke",revision:row.revision,balance:row.balance,totalXp:row.total_xp,
    afterBalance:row.balance+sign*reward.totalCoins,afterXp,afterTitle:economyTitle(afterLevel),
    blocked:row.dependent ? "Cần rà soát quyền thưởng của lượt chơi phát sinh sau." :
      row.score===0 ? "Lượt này không có thưởng." :
      row.balance+sign*reward.totalCoins<0 ? "Ví không đủ xu sau khi mua vật phẩm. Cần rà soát giao dịch." : null};
}
async function economyAdjust(req,db,actor,now,action) {
  const b=await readBody(req,2048);
  check(Object.keys(b).every(k=>["sessionId","reason","operationId","revision"].includes(k)) &&
    typeof b.sessionId==="string" && typeof b.reason==="string" && b.reason.trim().length>=3 && b.reason.length<=240 &&
    /^[a-f0-9-]{36}$/.test(b.operationId || "") && Number.isSafeInteger(b.revision),400,"Yêu cầu điều chỉnh không hợp lệ");
  const args=[b.operationId,b.sessionId,action,actor,b.reason.trim(),b.revision,now,b.sessionId];
  const previous=()=>db.prepare("SELECT * FROM economy_operations WHERE id=?").bind(b.operationId).first();
  const matches=row=>row && row.session_id===b.sessionId && row.action===action && row.actor===actor && row.reason===b.reason.trim() && row.revision===b.revision;
  const prior=await previous();
  if(prior) {check(matches(prior),409,"Mã thao tác đã dùng");return json({ok:true});}
  try {
    const inserted=await db.prepare(`INSERT INTO economy_operations
      SELECT ?,?,?,?,?,?,balance,total_xp,? FROM player_wallets JOIN economy_settlements USING(player_id)
      WHERE session_id=?`).bind(...args).run();
    check(inserted.meta.changes>0,404,"Không tìm thấy lượt chơi");
  } catch(error) {
    if(error instanceof ApiError) throw error;
    if(!matches(await previous())) throw new ApiError(409,"Dữ liệu đã thay đổi hoặc có lượt phụ thuộc. Hãy xem lại dự kiến.");
  }
  return json({ok:true});
}
async function adminEconomy(req,db,url,actor,now) {
  const path=url.pathname.slice("/api/admin/economy/".length);
  if(req.method==="POST" && ["revoke","restore"].includes(path)) return economyAdjust(req,db,actor,now,path);
  check(req.method==="GET",405,"Phương thức không hợp lệ");
  if(path==="rules") return json(await publicEconomyRules(db));
  if(path==="transactions") return json(await economyHistory(db,url.searchParams.get("player"),url));
  if(path.startsWith("settlements/")) return json(await adjustmentPreview(db,path.slice(12)));
  if(path.startsWith("players/")) {
    const id=path.slice(8), page=pageNumber(url), offset=(page-1)*20;
    const sections={
      claims:`SELECT t.kind,t.threshold,t.session_id,s.reversed FROM economy_transactions t
        JOIN economy_settlements s USING(session_id) WHERE t.player_id=? AND t.threshold IS NOT NULL ORDER BY t.created_at DESC,t.id DESC`,
      sessions:"SELECT session_id,score,previous_level,new_level,reversed FROM economy_settlements WHERE player_id=? ORDER BY sequence DESC",
      actions:`SELECT o.actor,o.reason,o.action,o.created_at FROM economy_operations o JOIN economy_settlements s USING(session_id)
        WHERE s.player_id=? ORDER BY o.created_at DESC,o.id DESC`
    };
    const key=url.searchParams.get("section") || "claims";
    check(Object.hasOwn(sections,key),400,"Mục không hợp lệ");
    const {results}=await db.prepare(sections[key]+" LIMIT 21 OFFSET ?").bind(id,offset).all();
    return json({rows:results.slice(0,20),hasMore:results.length>20 && page<500});
  }
  if(path==="players") {
    const q=url.searchParams.get("q") || "", page=pageNumber(url);
    check(q.length<=64,400,"Tìm kiếm quá dài");
    const order=url.searchParams.get("sort")==="balance" ? "balance" : "total_xp";
    const {results}=await db.prepare(`SELECT w.*,display_name AS name,is_banned AS banned,public_code AS publicCode,
      MAX(p.updated_at,w.updated_at,COALESCE((SELECT MAX(started_at) FROM game_sessions WHERE player_id=p.id),0),
      COALESCE((SELECT MAX(last_seen_at) FROM player_auth_sessions WHERE player_id=p.id),0)) AS lastActivity
      FROM economy_wallet w JOIN players p ON p.id=w.player_id JOIN player_profiles f ON f.player_id=p.id
      WHERE (instr(lower(display_name),lower(?)) OR instr(public_code,upper(?))) AND is_banned>=?
      ORDER BY `+order+" DESC,w.player_id LIMIT 21 OFFSET ?").bind(q,q,url.searchParams.get("filter")==="banned"?1:0,(page-1)*20).all();
    return json({rows:results.slice(0,20).map(r=>({...r,...economyTitle(r.level)})),page,hasMore:results.length>20});
  }
  if(path==="audit") {
    const page=pageNumber(url);
    const {results}=await db.prepare(`SELECT o.*,SUM(t.coins) AS coin_delta,SUM(t.xp) AS xp_delta FROM
      (SELECT * FROM economy_operations ORDER BY created_at DESC,id DESC LIMIT 21 OFFSET ?) o
      JOIN economy_transactions t ON t.operation_id=o.id GROUP BY o.id ORDER BY o.created_at DESC,o.id DESC`).bind((page-1)*20).all();
    return json({rows:results.slice(0,20),hasMore:results.length>20});
  }
  check(path==="overview",404,"Không tìm thấy API");
  const days=Number(url.searchParams.get("days") || 7);check([7,30].includes(days),400,"Chọn 7 hoặc 30 ngày");
  const today=periodStart("daily",now),start=today-(days-1)*86400000;
  const queries=[
    db.prepare(`SELECT COALESCE(SUM(balance),0) AS supply,COALESCE(SUM(earned),0) AS issued,COALESCE(SUM(revoked),0) AS netRevoked,
      COALESCE(SUM(total_xp),0) AS xp,MAX(level) AS maxLevel,AVG(level) AS avgLevel,COUNT(CASE WHEN balance>0 OR total_xp>0 THEN 1 END) AS owners FROM economy_wallet`),
    db.prepare(`SELECT date((created_at+25200000)/1000,'unixepoch') AS day,SUM(CASE WHEN operation_id IS NULL THEN coins ELSE 0 END) AS issued,
      SUM(CASE WHEN operation_id IS NULL THEN xp ELSE 0 END) AS xp,-SUM(MIN(coins,0)) AS revoked,COUNT(*) AS transactions
      FROM economy_transactions WHERE created_at>=? GROUP BY day ORDER BY day`).bind(start),
    db.prepare("SELECT level,COUNT(*) AS players FROM economy_wallet GROUP BY level ORDER BY level"),
    db.prepare("SELECT CASE WHEN balance=0 THEN '0' WHEN balance<100 THEN '1–99' WHEN balance<1000 THEN '100–999' ELSE '1000+' END AS band,COUNT(*) AS players FROM player_wallets GROUP BY band"),
    db.prepare("SELECT kind,SUM(coins) AS coins,COUNT(*) AS count FROM economy_transactions WHERE created_at>=? GROUP BY kind").bind(start),
    db.prepare(`WITH reward_signals AS MATERIALIZED (
      SELECT player_id,'Kỷ lục trong kỳ' AS signal,COUNT(*) AS count FROM economy_transactions WHERE kind='PERSONAL_BEST_REWARD' AND created_at>=?
      GROUP BY player_id HAVING COUNT(*)>=5
      UNION ALL SELECT player_id,'Lượt trong 10 phút',COUNT(*) FROM economy_settlements WHERE created_at>=? GROUP BY player_id HAVING COUNT(*)>=10
      UNION ALL SELECT player_id,'Xu phát hành trong 10 phút',SUM(coins) FROM economy_transactions WHERE operation_id IS NULL AND created_at>=?
      GROUP BY player_id HAVING SUM(coins)>=500), activity_signals AS MATERIALIZED (
      SELECT player_id,'Gửi lại trong kỳ' AS signal,SUM(retries) AS count FROM economy_settlements WHERE created_at>=? GROUP BY player_id HAVING SUM(retries)>=3
      UNION ALL SELECT player_id,'Phiên mở đồng thời',COUNT(*) FROM game_sessions WHERE status='open' AND expires_at>?
      GROUP BY player_id HAVING COUNT(*)>=4
      UNION ALL SELECT s.player_id,'Điều chỉnh cùng lượt',COUNT(*) FROM economy_operations o JOIN economy_settlements s USING(session_id)
      WHERE o.created_at>=? GROUP BY o.session_id HAVING COUNT(*)>=3)
      SELECT * FROM reward_signals UNION ALL SELECT * FROM activity_signals ORDER BY count DESC LIMIT 30`).bind(start,now-600000,now-600000,start,now,start),
    db.prepare(`SELECT COUNT(*) AS transactions,COALESCE(SUM(CASE WHEN operation_id IS NULL THEN coins ELSE 0 END),0) AS issued,
      COALESCE(-SUM(MIN(0,coins)),0) AS revoked FROM economy_transactions WHERE created_at>=?`).bind(today),
    db.prepare("SELECT action,COUNT(*) AS count FROM economy_operations GROUP BY action")
  ];
  const [totals,daily,levels,balances,sources,review,dailyTotal,ops]=await db.batch(queries);
  return json({totals:totals.results[0],today:dailyTotal.results[0],operations:Object.fromEntries(ops.results.map(r=>[r.action,r.count])),
    daily:daily.results,levels:levels.results,balances:balances.results,sources:sources.results,review:review.results});
}
