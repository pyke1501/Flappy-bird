const adminKeys = new Map();
const adminHeaders = {"Cache-Control":"no-store","X-Content-Type-Options":"nosniff",
  "Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
const decodeJwt = part => Uint8Array.from(atob(part.replaceAll("-","+").replaceAll("_","/")),ch=>ch.charCodeAt(0));

async function adminIdentity(req, env, url, now) {
  const {ADMIN_HOST, ACCESS_ISSUER, ACCESS_AUD, ADMIN_EMAILS} = env;
  check(ADMIN_HOST && url.host===ADMIN_HOST && url.protocol==="https:" &&
    /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(ACCESS_ISSUER || "") &&
    ACCESS_AUD && ADMIN_EMAILS?.trim(),403,"Quản trị chưa khả dụng");
  const token = req.headers.get("Cf-Access-Jwt-Assertion");
  check(token && token.length<=8192 && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token),403,"Cần xác thực quản trị");
  try {
    const [header,payload,signature] = token.split(".");
    const decoder = new TextDecoder();
    const {alg,kid} = JSON.parse(decoder.decode(decodeJwt(header)));
    const claims = JSON.parse(decoder.decode(decodeJwt(payload)));
    const seconds = now/1000;
    check(alg==="RS256" && typeof kid==="string" && claims.iss===ACCESS_ISSUER &&
      Array.isArray(claims.aud) && claims.aud.includes(ACCESS_AUD) &&
      Number.isFinite(claims.exp) && claims.exp>seconds &&
      Number.isFinite(claims.nbf) && claims.nbf<=seconds &&
      typeof claims.email==="string" && ADMIN_EMAILS.toLowerCase().split(",").map(s=>s.trim()).includes(claims.email.toLowerCase()),
      403,"Quyền quản trị không hợp lệ");
    let cached = adminKeys.get(ACCESS_ISSUER);
    if (!cached || now-cached.at>300000) {
      const response = await fetch(ACCESS_ISSUER+"/cdn-cgi/access/certs",{redirect:"error",signal:AbortSignal.timeout(4000)});
      check(response.ok,403,"Không xác thực được quản trị");
      const {keys} = await response.json();
      cached = {keys,at:now};
      adminKeys.set(ACCESS_ISSUER,cached);
    }
    const jwk = cached.keys.find(key=>key.kid===kid && key.kty==="RSA" && (!key.alg || key.alg==="RS256"));
    check(jwk,403,"Không xác thực được quản trị");
    const key = await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
    check(await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,decodeJwt(signature),new TextEncoder().encode(header+"."+payload)),
      403,"Không xác thực được quản trị");
    return claims.email.toLowerCase();
  } catch {
    throw new ApiError(403,"Không xác thực được quản trị");
  }
}

const actionSpecs = {
  ban:{table:"players",id:"id",field:"is_banned",value:"1"},
  unban:{table:"players",id:"id",field:"is_banned",value:"0"},
  rename:{table:"players",id:"id",field:"display_name"},
  hide:{table:"scores",id:"session_id",field:"verification_status",value:"hidden"},
  restore:{table:"scores",id:"session_id",field:"verification_status",value:"verified"}
};

export function moderationStatement(action, target, value, actor, reason, requestId, now) {
  const spec = actionSpecs[action];
  return {
    sql:`INSERT INTO admin_audit_logs(id,actor,action,target_id,reason,before_value,after_value,created_at)
      SELECT ?,?,?,?,?,CAST(${spec.field} AS TEXT),?,? FROM ${spec.table}
      WHERE ${spec.id}=? AND CAST(${spec.field} AS TEXT)<>? ON CONFLICT(id) DO NOTHING`,
    params:[requestId,actor,action,target,reason,spec.value ?? value,now,target,spec.value ?? value]
  };
}

async function adminOverview(db, url, now) {
  const today = periodStart("daily",now);
  const seven = today-6*dayMs;
  const days = Number(url.searchParams.get("days") || 7);
  check(days===7 || days===30,400,"Chọn 7 hoặc 30 ngày");
  const start = today-(days-1)*dayMs;
  const [players,scores,rejected,activity,failures,distribution] = await db.batch([
    db.prepare("SELECT COUNT(*) AS identities,COUNT(CASE WHEN is_banned=1 THEN 1 END) AS banned FROM players"),
    db.prepare(`SELECT COUNT(CASE WHEN verification_status='hidden' THEN 1 END) AS hidden,
      COUNT(CASE WHEN verification_status='verified' THEN 1 END) AS runs,
      COALESCE(SUM(CASE WHEN verification_status='verified' THEN score END),0) AS total,
      MAX(CASE WHEN verification_status='verified' THEN score END) AS best,
      COALESCE(AVG(CASE WHEN verification_status='verified' THEN score END),0) AS average,
      COUNT(DISTINCT CASE WHEN verification_status='verified' AND achieved_at>=? THEN player_id END) AS activeToday,
      COUNT(DISTINCT CASE WHEN verification_status='verified' AND achieved_at>=? THEN player_id END) AS activeWeek,
      COUNT(CASE WHEN verification_status='verified' AND achieved_at>=? THEN 1 END) AS runs24h FROM scores`)
      .bind(today,seven,now-dayMs),
    db.prepare("SELECT COUNT(*) AS rejected FROM game_sessions WHERE status='rejected'"),
    db.prepare(`SELECT ${dayKeySql} AS day,COUNT(*) AS runs,COUNT(DISTINCT player_id) AS players
      FROM scores WHERE verification_status='verified' AND achieved_at>=? GROUP BY day`).bind(start),
    db.prepare(`SELECT date((completed_at+25200000)/1000,'unixepoch') AS day,COUNT(*) AS rejected
      FROM game_sessions WHERE status='rejected' AND completed_at>=? GROUP BY day`).bind(start),
    db.prepare(`SELECT CASE WHEN score<10 THEN 0 WHEN score<25 THEN 1 WHEN score<50 THEN 2
      WHEN score<100 THEN 3 ELSE 4 END AS bucket,COUNT(*) AS runs
      FROM scores WHERE verification_status='verified' AND achieved_at>=? GROUP BY bucket`).bind(start)
  ]);
  const good = new Map(activity.results.map(row=>[row.day,row]));
  const bad = new Map(failures.results.map(row=>[row.day,row.rejected]));
  const series = Array.from({length:days},(_,index)=>{
    const day = new Date(start+index*dayMs+25200000).toISOString().slice(0,10);
    return {...(good.get(day) || {day,runs:0,players:0}),rejected:bad.get(day) || 0};
  });
  return json({metrics:{...players.results[0],...scores.results[0],...rejected.results[0]},series,distribution:distribution.results,updatedAt:now});
}

const adminPlayerFields = `p.id,f.public_code AS publicCode,p.display_name AS name,p.created_at AS createdAt,p.is_banned AS banned,
  MAX(p.updated_at,COALESCE((SELECT MAX(started_at) FROM game_sessions WHERE player_id=p.id),0),
  COALESCE((SELECT MAX(last_seen_at) FROM player_auth_sessions WHERE player_id=p.id),0)) AS lastActivity,
  (SELECT score FROM period_bests WHERE period='all' AND start_at=0 AND player_id=p.id) AS best`;

async function adminList(db, url, now, path) {
  const page = pageNumber(url);
  const offset = (page-1)*20;
  const queries = {
    "/api/admin/rejected-sessions": [`SELECT id,player_id AS playerId,rejection_reason AS reason,completed_at AS completedAt
      FROM game_sessions WHERE status='rejected' ORDER BY completed_at DESC,id DESC LIMIT 21 OFFSET ?`,offset],
    "/api/admin/audit-logs": [`SELECT id,actor,action,target_id AS targetId,reason,before_value AS beforeValue,
      after_value AS afterValue,created_at AS createdAt FROM admin_audit_logs WHERE created_at>=?
      ORDER BY created_at DESC,id DESC LIMIT 21 OFFSET ?`,now-90*dayMs,offset],
    "/api/admin/scores": [`SELECT s.session_id AS id,s.player_id AS playerId,p.display_name AS name,
      s.score,s.duration_ms AS durationMs,s.achieved_at AS completedAt,s.verification_status AS status
      FROM scores s JOIN players p ON p.id=s.player_id WHERE s.verification_status=?
      ORDER BY s.score DESC,s.achieved_at,s.session_id LIMIT 21 OFFSET ?`,
      url.searchParams.get("status")==="hidden" ? "hidden" : "verified",offset]
  };
  if (path==="/api/admin/players") {
    const search = (url.searchParams.get("q") || "").trim().normalize("NFC");
    check([...search].length<=32,400,"Tìm kiếm quá dài");
    const filter = url.searchParams.get("filter") || "all";
    const sort = url.searchParams.get("sort") || "activity";
    check(["all","active","banned"].includes(filter) && ["activity","best"].includes(sort),400,"Bộ lọc không hợp lệ");
    const where = filter==="banned" ? "AND p.is_banned=1" : filter==="active"
      ? "AND p.is_banned=0 AND EXISTS(SELECT 1 FROM scores WHERE player_id=p.id AND verification_status='verified' AND achieved_at>=?)" : "";
    const order = sort==="best" ? "best DESC, lastActivity DESC" : "lastActivity DESC";
    queries[path] = [`WITH listed AS (
      SELECT ${adminPlayerFields} FROM players p JOIN player_profiles f ON f.player_id=p.id
      WHERE (?='' OR instr(lower(p.display_name),lower(?))>0 OR f.public_code=upper(?)) ${where}
      ORDER BY ${order},p.id LIMIT 21 OFFSET ?
      ) SELECT listed.*, (SELECT COUNT(*) FROM scores WHERE player_id=listed.id AND verification_status='verified') AS runs,
      (SELECT COALESCE(SUM(score),0) FROM scores WHERE player_id=listed.id AND verification_status='verified') AS total
      FROM listed ORDER BY ${order},id`,search,search,search,...(filter==="active"?[now-7*dayMs]:[]),offset];
  }
  const query = queries[path];
  check(query,404,"Không tìm thấy API");
  const [sql,...params] = query;
  const {results} = await db.prepare(sql).bind(...params).all();
  return json({rows:results.slice(0,20),hasMore:results.length>20 && page<500,page});
}

async function adminApi(req, env, url, now) {
  const path = url.pathname;
  const method = req.method;
  check(url.protocol==="https:" && url.host===env.ADMIN_HOST &&
    ["access","password"].includes(env.ADMIN_AUTH_MODE),403,"Quản trị chưa khả dụng");
  if (method!=="GET" && method!=="HEAD")
    check(req.headers.get("Origin")===url.origin,403,"Nguồn không hợp lệ");
  const actor = env.ADMIN_AUTH_MODE==="password" ? await passwordGate(req,env,url,now) : await adminIdentity(req,env,url,now);
  if (actor instanceof Response) return actor;
  if (path==="/api/admin/auth/session" && method==="GET") return json({actor,mode:env.ADMIN_AUTH_MODE});
  if (path.startsWith("/api/admin/auth/") || path.startsWith("/admin/login"))
    throw new ApiError(404,"Không tìm thấy trang");
  if (!path.startsWith("/api/")) {
    check(method==="GET" || method==="HEAD",405,"Phương thức không hợp lệ");
    return adminAsset(path==="/admin" || path==="/admin/" ? "/admin/index.html" : path,method);
  }
  const db = env.DB;
  await rate(db,"admin:"+await hash(actor),now,60);
  if(path.startsWith("/api/admin/economy/")) return adminEconomy(req,db,url,actor,now);
  if(path.startsWith("/api/admin/shop/")) return adminShop(db,url,method);
  if(path==="/api/admin/accounts") return adminAccounts(req,db,url,actor,now);
  const target = path.match(/^\/api\/admin\/(players|scores)\/([\w-]{1,64})(?:\/(ban|unban|rename|hide|restore))?$/);
  if (method==="GET") {
    if (path==="/api/admin/overview") return adminOverview(db,url,now);
    if (target?.[1]==="players" && !target[3]) {
      const [person,stats] = await db.batch([
        db.prepare(`SELECT ${adminPlayerFields} FROM players p JOIN player_profiles f ON f.player_id=p.id WHERE p.id=?`).bind(target[2]),
        db.prepare("SELECT "+metrics+" "+verifiedScores).bind(target[2])
      ]);
      check(person.results.length,404,"Không tìm thấy người chơi");
      return json({player:person.results[0],stats:stats.results[0],economy:await wallet(db,target[2])});
    }
    return adminList(db,url,now,path);
  }
  check(method==="POST" && target?.[3],404,"Không tìm thấy API");
  check(req.headers.get("Origin")===url.origin,403,"Nguồn không hợp lệ");
  const [,resource,id,action] = target;
  check((resource==="players")===["ban","unban","rename"].includes(action),404,"Không tìm thấy API");
  const body = await readBody(req,2048);
  const reason = typeof body.reason==="string" ? body.reason.trim() : "";
  check(reason.length>=3 && reason.length<=240 && !/[\p{Cc}\p{Cf}]/u.test(reason),400,"Lý do cần 3–240 ký tự");
  check(typeof body.requestId==="string" && /^[a-f0-9-]{36}$/.test(body.requestId),400,"Mã yêu cầu không hợp lệ");
  const value = action==="rename" ? nickname(body.name) : null;
  const {sql,params} = moderationStatement(action,id,value,actor,reason,body.requestId,now);
  const [,log] = await db.batch([
    db.prepare(sql).bind(...params),
    db.prepare("SELECT actor,action,target_id,reason,after_value FROM admin_audit_logs WHERE id=?").bind(body.requestId)
  ]);
  const entry = log.results[0];
  if (!entry) {
    const spec = actionSpecs[action];
    const exists = await db.prepare(`SELECT 1 FROM ${spec.table} WHERE ${spec.id}=?`).bind(id).first();
    check(exists,404,"Không tìm thấy đối tượng");
    return json({ok:true,changed:false});
  }
  check(entry.actor===actor && entry.action===action && entry.target_id===id && entry.reason===reason &&
    entry.after_value===(actionSpecs[action].value ?? value),409,"Mã yêu cầu đã được dùng");
  return json({ok:true,changed:true});
}
