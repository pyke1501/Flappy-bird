const json = (data, status = 200, extra = {}) => Response.json(data, {status, headers: {"Cache-Control":"no-store", ...extra}});
class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function check(ok, status, message) { if (!ok) throw new ApiError(status, message); }
async function hash(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2,"0")).join("");
}
function nickname(value) {
  check(typeof value === "string", 400, "Tên không hợp lệ");
  const name = value.normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu,"").trim();
  check([...name].length >= 2 && [...name].length <= 20 && /^[\p{L}\p{M}\p{N} ._-]+$/u.test(name) &&
    !/(?:^|\s)(?:địt|đụ|fuck)(?:$|\s)/iu.test(name), 400, "Tên cần 2–20 ký tự hợp lệ");
  return name;
}
async function readBody(req, limit = 40000) {
  check(req.headers.get("content-type")?.startsWith("application/json"),415,"Cần dữ liệu JSON");
  const reader = req.body?.getReader();
  check(reader,400,"Thiếu dữ liệu");
  const decoder = new TextDecoder();
  let size = 0, raw = "";
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { await reader.cancel(); throw new ApiError(413,"Dữ liệu quá lớn"); }
    raw += decoder.decode(value,{stream:true});
  }
  try {
    const body = JSON.parse(raw + decoder.decode());
    if (!body || typeof body !== "object" || Array.isArray(body)) throw Error();
    return body;
  } catch { throw new ApiError(400,"JSON không hợp lệ"); }
}
function periodStart(period, now) {
  if (period === "all") return 0;
  check(["daily","weekly"].includes(period),400,"Bộ lọc không hợp lệ");
  const offset = 7*3600000, day = 86400000;
  const midnight = Math.floor((now+offset)/day)*day;
  const weekdays = period === "weekly" ? (new Date(midnight).getUTCDay()+6)%7 : 0;
  return midnight - weekdays*day - offset;
}
async function rankings(db, period, now, id, personal) {
  const start = periodStart(period,now);
  const ordered = `SELECT b.player_id,b.score,p.display_name AS name,w.level,
    ROW_NUMBER() OVER(ORDER BY b.score DESC,b.achieved_at,b.player_id) AS rank
    FROM period_bests b JOIN players p ON p.id=b.player_id JOIN economy_wallet w ON w.player_id=p.id
    WHERE b.period=? AND b.start_at=? AND p.is_banned=0
    ORDER BY b.score DESC,b.achieved_at,b.player_id`;
  const sql = "SELECT rank,score,name,level,(player_id=?) AS mine FROM (" +
    ordered + (personal ? ") WHERE player_id=?" : " LIMIT 100) ORDER BY rank");
  const args = [id,period,start];
  if (personal) args.push(id);
  return (await db.prepare(sql).bind(...args).all()).results.map(row=>({...row,...economyTitle(row.level)}));
}
async function rate(db, key, now, limit) {
  const bucket = Math.floor(now/60000);
  const row = await db.prepare(`INSERT INTO rate_limits VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET
    count=CASE WHEN bucket=excluded.bucket THEN count+1 ELSE 1 END,bucket=excluded.bucket
    WHERE bucket<>excluded.bucket OR count<? RETURNING count`).bind(key,bucket,limit).first();
  check(row,429,"Thao tác quá nhanh");
}
async function handle(req,env) {
  const url = new URL(req.url), path = url.pathname;
  if (path==="/admin" || path.startsWith("/admin/") || path==="/api/admin" || path.startsWith("/api/admin/"))
    return adminApi(req,env,url,Date.now());
  if (!path.startsWith("/api/")) return env.ASSETS.fetch(req);
  const db = env.DB, now = Date.now(), method = req.method;
  const token = req.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-flappy=([a-f0-9]{64})(?:;|$)/)?.[1];
  const foundation = /^\/api\/(profile|auth|sync|shop)\//.test(path);
  if (method !== "GET") {
    const origin = req.headers.get("Origin");
    check(origin===url.origin || (!origin && !foundation && !req.headers.has("Sec-Fetch-Site")),403,"Nguồn không hợp lệ");
  }
  const ip = await hash(req.headers.get("CF-Connecting-IP") || "local");
  await rate(db,"api:"+ip,now,180);
  const player = await getAuthenticatedPlayer(db,token,now);
  const accountPath=path.startsWith("/api/auth/") ? path.slice(10) : "";
  check(!player?.is_banned || accountPath==="logout" || accountPath==="login",403,"Người chơi đã bị khóa");
  const body = method === "GET" ? {} : await readBody(req,foundation ? 4096 : 40000);
  if (accountPaths.has(accountPath)) {
    check(url.protocol==="https:" || ["localhost","127.0.0.1"].includes(url.hostname),403,"Cần kết nối HTTPS.");
    check(accountPath!=="register" || !token || player,401,"Phiên khách đã hết hạn. Hãy khôi phục hồ sơ hoặc đăng xuất.");
    const owner=req.headers.get("X-Flappy-Profile");
    check(!owner || owner===player?.public_code,409,"Hồ sơ đã thay đổi trên thiết bị");
    return accountsApi(db,player,now,ip,accountPath,method,body);
  }
  if (path==="/api/auth/recovery/restore" && method==="POST") return restoreIdentity(db,player,now,ip,body);
  if (path === "/api/players" && method === "POST") {
    if (player) return json({name:player.display_name});
    await rate(db,"new:"+ip,now,8);
    const name = nickname(body.name);
    const secret = randomHex(32);
    await db.prepare("INSERT INTO players(id,display_name,credential_hash,created_at,updated_at) VALUES(?,?,?,?,?)")
      .bind(crypto.randomUUID(),name,await hash(secret),now,now).run();
    return json({name},201,{"Set-Cookie":sessionCookie(secret)});
  }
  if (path === "/api/leaderboard" && method === "GET") {
    return json({rows:await rankings(db,url.searchParams.get("period") || "all",now,player?.id || "",false),updatedAt:now});
  }
  check(player,401,"Phiên online đã hết hạn hoặc chưa có danh tính");
  const expectedProfile = req.headers.get("X-Flappy-Profile");
  check(!expectedProfile || expectedProfile===player.public_code,409,"Hồ sơ đã thay đổi trên thiết bị");
  if (path.startsWith("/api/economy/") && method==="GET") return economyApi(db,player.id,url);
  if (path.startsWith("/api/shop/")) return shopApi(db,player,url,method,body,now);
  if (path.startsWith("/api/profile/") && method==="GET") return profileApi(db,player,now,url);
  if (path.startsWith("/api/auth/")) return deviceApi(db,player,now,path,method,body);
  if (path==="/api/sync/state" || (path==="/api/sync/me" && method==="GET")) return syncApi(db,player,now,method,body);
  if (path === "/api/players/me" && method === "GET") return json({name:player.display_name});
  if (path === "/api/players/me" && method === "PATCH") {
    const name = nickname(body.name);
    await db.prepare("UPDATE players SET display_name=?,updated_at=? WHERE id=?").bind(name,now,player.id).run();
    return json({name});
  }
  if (path === "/api/leaderboard/me" && method === "GET") {
    const [me] = await rankings(db,url.searchParams.get("period") || "all",now,player.id,true);
    return json({me:me || null});
  }
  if (path === "/api/game/start" && method === "POST") {
    await rate(db,"start:"+player.id,now,24);
    const session = crypto.randomUUID(), seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const expires = now+15*60000;
    await db.prepare("INSERT INTO game_sessions(id,player_id,seed,game_version,started_at,expires_at) VALUES(?,?,?,?,?,?)")
      .bind(session,player.id,seed,Flight.version,now,expires).run();
    return json({session,seed,expires,lifetimeMs:expires-now,version:Flight.version},201);
  }
  if (path === "/api/game/finish" && method === "POST") {
    await rate(db,"finish:"+player.id,now,30);
    check(typeof body.session === "string" && body.session.length===36,400,"Phiên không hợp lệ");
    const run = await db.prepare("SELECT * FROM game_sessions WHERE id=? AND player_id=?").bind(body.session,player.id).first();
    check(run,404,"Không tìm thấy phiên");
    if(run.status==="verified") await db.prepare("UPDATE economy_settlements SET retries=retries+1 WHERE session_id=?").bind(run.id).run();
    check(run.status!=="rejected",422,"Replay không hợp lệ");
    check(run.status==="open",409,"Phiên đã kết thúc");
    check(run.expires_at>=now && run.game_version===Flight.version,410,"Phiên đã hết hạn");
    check(Object.keys(body).every(key=>["session","ticks","flaps","score"].includes(key)),400,"Trường kết quả không hợp lệ");
    const score = Flight.verify(run.seed,body.ticks,body.flaps);
    const duration = Math.round(body.ticks*1000/60);
    if (score===null || "score" in body || duration > now-run.started_at+150) {
      await db.prepare("UPDATE game_sessions SET status='rejected',rejection_reason=?,completed_at=? WHERE id=? AND status='open'")
        .bind("Replay or elapsed time invalid",now,run.id).run();
      throw new ApiError(422,"Replay không hợp lệ");
    }
    const [prior, write] = await db.batch([
      db.prepare("SELECT MAX(score) AS best FROM scores WHERE player_id=? AND verification_status='verified'").bind(player.id),
      db.prepare(`INSERT INTO scores(session_id,player_id,score,duration_ms,achieved_at)
        SELECT id,player_id,?,?,? FROM game_sessions WHERE id=? AND status='open'
        AND EXISTS(SELECT 1 FROM players WHERE id=game_sessions.player_id AND is_banned=0)`).bind(score,duration,now,run.id)
    ]);
    check(write.meta.changes>0,409,"Phiên đã kết thúc");
    const record = score > (prior.results[0].best ?? -1);
    const [me] = record ? await rankings(db,"all",now,player.id,true) : [];
    const [rewards,economy]=await Promise.all([settlement(db,player.id,run.id),wallet(db,player.id)]);
    return json({verified:true,score,record,rank:me?.rank,rewards,economy});
  }
  throw new ApiError(404,"Không tìm thấy API");
}
export default {async fetch(req,env) {
  try { return await handle(req,env); }
  catch (err) { return json({error:err instanceof ApiError ? err.message : "Dịch vụ tạm thời gián đoạn"}, err instanceof ApiError ? err.status : 503); }
}};
