const dayMs = 86400000;
const yearMs = 365 * dayMs;
const defaultEquipment = {bird:"yellow", pipe:"classic", background:"auto"};
const skinCatalog = {bird:BIRD_THEMES, pipe:PIPE_THEMES, background:BACKGROUND_THEMES};
const missionCap = Math.max(...Object.values(skinCatalog).flatMap(group=>Object.values(group).map(skin=>skin.threshold || 0)));
const base64url = bytes => btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
const randomHex = length => [...crypto.getRandomValues(new Uint8Array(length))].map(byte=>byte.toString(16).padStart(2,"0")).join("");
const sessionCookie = (secret, age = 31536000) => "__Host-flappy="+secret+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+age;
const verifiedScores = "FROM scores WHERE player_id=? AND verification_status='verified'";
const metrics = `COUNT(*) AS runs, COALESCE(SUM(score),0) AS total,
  MAX(score) AS best, COALESCE(AVG(score),0) AS average, COALESCE(SUM(duration_ms),0) AS durationMs,
  COUNT(CASE WHEN score>=10 THEN 1 END) AS atLeast10, COUNT(CASE WHEN score>=25 THEN 1 END) AS atLeast25,
  COUNT(CASE WHEN score>=50 THEN 1 END) AS atLeast50, COUNT(CASE WHEN score>=100 THEN 1 END) AS atLeast100`;
const dayKeySql = "date((achieved_at+25200000)/1000,'unixepoch')";

function statsStart(filter, now) {
  if (filter === "7d" || filter === "30d") return periodStart("daily",now) - (parseInt(filter)-1)*dayMs;
  return periodStart(filter,now);
}

async function getAuthenticatedPlayer(db, token, now) {
  if (!token) return null;
  const player = await db.prepare(`SELECT p.id,p.display_name,p.is_banned,p.created_at,
    a.id AS device_id,a.last_seen_at,f.public_code,
    EXISTS(SELECT 1 FROM player_accounts c WHERE c.player_id=p.id) AS registered FROM player_auth_sessions a JOIN players p ON p.id=a.player_id
    JOIN player_profiles f ON f.player_id=p.id WHERE a.credential_hash=? AND a.revoked_at IS NULL AND a.expires_at>?`).bind(await hash(token),now).first();
  if (player && player.last_seen_at <= now-3600000) {
    await db.prepare("UPDATE player_auth_sessions SET last_seen_at=? WHERE id=? AND last_seen_at<=?")
      .bind(now,player.device_id,now-3600000).run();
  }
  return player;
}

async function profileApi(db, player, now, url) {
  const path = url.pathname;
  const id = player.id;
  if (path === "/api/profile/me") {
    const [profile, summary] = await db.batch([
      db.prepare(`SELECT public_code AS publicCode,
        EXISTS(SELECT 1 FROM player_recovery_credentials WHERE player_id=?) AS recoveryConfigured
        FROM player_profiles WHERE player_id=?`).bind(id,id),
      db.prepare("SELECT "+metrics+" "+verifiedScores).bind(id)
    ]);
    const ranks = await Promise.all(["daily","weekly","all"].map(period=>rankings(db,period,now,id,true)));
    return json({id,name:player.display_name,joinedAt:player.created_at,...profile.results[0],stats:summary.results[0],economy:await wallet(db,id),
      ranks:Object.fromEntries(["daily","weekly","all"].map((period,index)=>[period,ranks[index][0]?.rank ?? null]))});
  }
  if (path === "/api/profile/stats") {
    const filter = url.searchParams.get("period") || "all";
    const days = Number(url.searchParams.get("days") || 7);
    check(days===7 || days===30,400,"Biểu đồ cần 7 hoặc 30 ngày");
    const chartStart = statsStart(days+"d",now);
    const [summary, chart] = await db.batch([
      db.prepare("SELECT "+metrics+" "+verifiedScores+" AND achieved_at>=?").bind(id,statsStart(filter,now)),
      db.prepare(`SELECT ${dayKeySql} AS day, COUNT(*) AS runs, SUM(score) AS total, MAX(score) AS best
        FROM scores INDEXED BY scores_profile_history WHERE player_id=? AND verification_status='verified'
        AND achieved_at>=? GROUP BY day ORDER BY day`).bind(id,chartStart)
    ]);
    const byDay = new Map(chart.results.map(row=>[row.day,row]));
    const series = Array.from({length:days},(_,index)=>{
      const day = new Date(chartStart+index*dayMs+25200000).toISOString().slice(0,10);
      return byDay.get(day) || {day,runs:0,total:0,best:0};
    });
    return json({stats:summary.results[0],series});
  }
  if (path === "/api/profile/history") {
    const page = pageNumber(url);
    const {results} = await db.prepare(`SELECT score,duration_ms AS durationMs,achieved_at AS completedAt,
      verification_status AS status ${verifiedScores} ORDER BY achieved_at DESC,session_id DESC LIMIT 21 OFFSET ?`)
      .bind(id,(page-1)*20).all();
    return json({rows:results.slice(0,20),hasMore:results.length>20 && page<500,page});
  }
  throw new ApiError(404,"Không tìm thấy API");
}

function pageNumber(url) {
  const page = Number(url.searchParams.get("page") || 1);
  check(Number.isInteger(page) && page>=1 && page<=500,400,"Trang không hợp lệ");
  return page;
}

async function restoreIdentity(db, player, now, ip, body) {
  await rate(db,"recover:ip:"+ip,now,8);
  if (player) await rate(db,"recover:player:"+player.id,now,8);
  const code = typeof body.code === "string" ? body.code.trim() : "";
  check(/^FB-RK-[A-Za-z0-9_-]{32}$/.test(code),400,"Mã khôi phục không hợp lệ");
  const recoveryHash = await hash(code);
  const secret = randomHex(32);
  const row = await db.prepare(`INSERT INTO player_auth_sessions(player_id,credential_hash,created_at,last_seen_at,expires_at)
    SELECT p.id,?,?,?,? FROM player_recovery_credentials r JOIN players p ON p.id=r.player_id
    WHERE r.recovery_hash=? AND p.is_banned=0
    AND NOT EXISTS(SELECT 1 FROM player_accounts WHERE player_id=p.id)
    AND (? IS NULL OR p.id=? OR ?=1)
    AND (SELECT COUNT(*) FROM player_auth_sessions WHERE player_id=p.id AND revoked_at IS NULL AND expires_at>?)<100
    RETURNING player_id AS id`)
    .bind(await hash(secret),now,now,now+yearMs,recoveryHash,player?.id ?? null,player?.id ?? null,Number(body.confirm===true),now).first();
  if (!row && player && body.confirm!==true) throw new ApiError(409,"Xác nhận chuyển hồ sơ để tiếp tục");
  check(row,400,"Mã khôi phục không hợp lệ");
  return json(row,200,{"Set-Cookie":sessionCookie(secret)});
}

async function deviceApi(db, player, now, path, method, body) {
  const id = player.id;
  if (method==="GET" && path==="/api/auth/recovery/status") {
    const row = await db.prepare("SELECT created_at AS createdAt FROM player_recovery_credentials WHERE player_id=?").bind(id).first();
    return json({configured:Boolean(row),createdAt:row?.createdAt ?? null,account:await accountSummary(db,id)});
  }
  if (method==="GET" && path==="/api/auth/devices") {
    const {results} = await db.prepare(`SELECT id,created_at AS createdAt,last_seen_at AS lastSeenAt,
      expires_at AS expiresAt,id=? AS current FROM player_auth_sessions
      WHERE player_id=? AND revoked_at IS NULL AND expires_at>? ORDER BY current DESC,last_seen_at DESC LIMIT 100`)
      .bind(player.device_id,id,now).all();
    return json({rows:results});
  }
  if (method!=="POST") throw new ApiError(405,"Phương thức không hợp lệ");
  await rate(db,"devices:"+id,now,12);
  if (path==="/api/auth/recovery/create") {
    const code = "FB-RK-"+base64url(crypto.getRandomValues(new Uint8Array(24)));
    await db.prepare(`INSERT INTO player_recovery_credentials VALUES(?,?,?)
      ON CONFLICT(player_id) DO UPDATE SET recovery_hash=excluded.recovery_hash,created_at=excluded.created_at`)
      .bind(id,await hash(code),now).run();
    return json({code},201);
  }
  if (path==="/api/auth/recovery/revoke") {
    await db.prepare("DELETE FROM player_recovery_credentials WHERE player_id=?").bind(id).run();
    return json({configured:false});
  }
  const baseSql = "UPDATE player_auth_sessions SET revoked_at=? WHERE player_id=? AND revoked_at IS NULL AND id";
  if (path==="/api/auth/devices/revoke") {
    check(typeof body.id==="string" && /^[a-f0-9]{32}$/.test(body.id) && body.id!==player.device_id,400,"Thiết bị không hợp lệ");
    const result = await db.prepare(baseSql+"=?").bind(now,id,body.id).run();
    check(result.meta.changes,404,"Không tìm thấy thiết bị");
    return json({ok:true});
  }
  if (path==="/api/auth/devices/revoke-others") {
    await db.prepare(baseSql+"<>?").bind(now,id,player.device_id).run();
    return json({ok:true});
  }
  if (path==="/api/auth/logout") {
    await db.prepare(baseSql+"=?").bind(now,id,player.device_id).run();
    return json({ok:true},200,{"Set-Cookie":sessionCookie("",0)});
  }
  throw new ApiError(404,"Không tìm thấy API");
}

function unlockedAt(progress) {
  return Object.entries(skinCatalog).flatMap(([kind,skins])=>Object.entries(skins)
    .filter(([,skin])=>(skin.threshold || 0)<=progress).map(([id])=>kind+":"+id));
}
const validUnlocks = new Set(unlockedAt(missionCap));

function shapeSync(row) {
  return {schemaVersion:1,revision:row?.revision ?? 0,progress:row?.progress ?? 0,
    unlocked:row ? JSON.parse(row.unlocked) : unlockedAt(0),
    equipment:row ? JSON.parse(row.equipment) : {...defaultEquipment},updatedAt:row?.updated_at ?? null,source:"legacy"};
}
async function syncApi(db, player, now, method, body) {
  const get = async () => {
    const state=shapeSync(await db.prepare("SELECT revision,progress,unlocked,equipment,updated_at FROM player_sync_state WHERE player_id=?").bind(player.id).first());
    if(player.registered) {
      const {best}=await db.prepare("SELECT MAX(score) AS best "+verifiedScores).bind(player.id).first();
      state.progress=Math.max(state.progress,Math.min(missionCap,best ?? 0));
      state.unlocked=[...new Set([...state.unlocked,...unlockedAt(state.progress)])].sort();
      state.source="account";
    }
    return {...state,ownerCode:player.public_code};
  };
  const current = await get();
  if (method==="GET") return json(current);
  check(method==="POST",405,"Phương thức không hợp lệ");
  await rate(db,"sync:"+player.id,now,20);
  check(Object.keys(body).every(key=>["schemaVersion","revision","progress","unlocked","equipment","ownerCode"].includes(key)) &&
    body.schemaVersion===1 && Number.isSafeInteger(body.revision) && body.revision>=0 &&
    Number.isInteger(body.progress) && body.progress>=0 && body.progress<=missionCap &&
    Array.isArray(body.unlocked) && body.unlocked.length<=validUnlocks.size && body.unlocked.every(id=>validUnlocks.has(id)) &&
    body.equipment && typeof body.equipment==="object" && !Array.isArray(body.equipment) &&
    Object.entries(body.equipment).every(([kind,id])=>Object.hasOwn(skinCatalog,kind) && typeof id==="string" && Object.hasOwn(skinCatalog[kind],id)),
    400,"Dữ liệu đồng bộ không hợp lệ");
  check(body.ownerCode===player.public_code,409,"Hồ sơ đã thay đổi");
  if (body.revision!==current.revision) return json({error:"Xung đột đồng bộ",state:current},409);
  const progress = player.registered ? current.progress : Math.max(body.progress,current.progress);
  const unlocked = [...new Set([...current.unlocked,...(player.registered ? [] : body.unlocked),...unlockedAt(progress)])].sort();
  const equipment = {...current.equipment};
  for (const [kind,id] of Object.entries(body.equipment)) {
    check(unlocked.includes(kind+":"+id),400,"Skin chưa được mở khóa");
    equipment[kind] = id;
  }
  if (progress===current.progress && JSON.stringify(unlocked)===JSON.stringify([...current.unlocked].sort()) &&
    JSON.stringify(equipment)===JSON.stringify(current.equipment)) return json(current);
  const result = current.revision===0
    ? await db.prepare("INSERT INTO player_sync_state VALUES(?,1,?,?,?,?) ON CONFLICT DO NOTHING")
        .bind(player.id,progress,JSON.stringify(unlocked),JSON.stringify(equipment),now).run()
    : await db.prepare("UPDATE player_sync_state SET revision=revision+1,progress=?,unlocked=?,equipment=?,updated_at=? WHERE player_id=? AND revision=?")
        .bind(progress,JSON.stringify(unlocked),JSON.stringify(equipment),now,player.id,current.revision).run();
  if (!result.meta.changes) return json({error:"Xung đột đồng bộ",state:await get()},409);
  return json({...current,revision:current.revision+1,progress,unlocked,equipment,updatedAt:now});
}
