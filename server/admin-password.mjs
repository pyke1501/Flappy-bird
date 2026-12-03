const adminCookieName = "__Host-flappy-admin";
const adminIdle = 30*60000;
const adminLifetime = 8*3600000;

function passwordConfig(env) {
  const parts = /^pbkdf2-sha256\$600000\$([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(env.ADMIN_PASSWORD_HASH || "");
  check(parts && /^[A-Za-z0-9._-]{1,64}$/.test(env.ADMIN_USERNAME || "") && env.DB,403,"Quản trị chưa khả dụng");
  return {salt:parts[1],verifier:parts[2],identity:env.ADMIN_USERNAME};
}

function adminCookie(token,seconds) {
  return `${adminCookieName}=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${seconds}`;
}

async function reserveLogin(db,scope,limit,now) {
  const slot = await db.prepare(`INSERT INTO admin_login_limits VALUES(?,?,1)
    ON CONFLICT(scope) DO UPDATE SET
      attempts=CASE WHEN until_at<=? THEN 1 ELSE attempts+1 END,
      until_at=CASE WHEN until_at<=? THEN excluded.until_at ELSE until_at END
    WHERE until_at<=? OR attempts<? RETURNING attempts`)
    .bind(scope,now+15*60000,now,now,now,limit).first();
  check(slot,429,"Quá nhiều lần đăng nhập. Vui lòng thử lại sau 15 phút.");
}

async function loginAdmin(req,env,config,now,version) {
  const body = await readBody(req,1024);
  check(typeof body.username==="string" && body.username.length<=64 &&
    typeof body.proof==="string" && /^[a-f0-9]{64}$/.test(body.proof),400,"Dữ liệu đăng nhập không hợp lệ");
  const db = env.DB;
  const ip = await hash(req.headers.get("CF-Connecting-IP") || "unknown");
  // Keep abandoned IP buckets bounded even if nobody successfully signs in.
  await db.prepare(`DELETE FROM admin_login_limits WHERE scope IN
    (SELECT scope FROM admin_login_limits WHERE until_at<=? ORDER BY until_at LIMIT 16)`).bind(now).run();
  await reserveLogin(db,"ip:"+ip,5,now);
  // One configured account. Invented usernames cannot create fresh account buckets.
  await reserveLogin(db,"account:"+config.identity,15,now);
  const actual = await hash("flappy-admin-verifier-v1:"+body.proof);
  let difference = 0;
  for (let i=0;i<64;i++) difference |= actual.charCodeAt(i)^config.verifier.charCodeAt(i);
  check(difference===0 && body.username===config.identity,401,"Tên đăng nhập hoặc mật khẩu không đúng");
  const token = randomHex(32);
  await db.batch([
    db.prepare("DELETE FROM admin_sessions WHERE expires_at<=? OR last_seen_at<=? OR credential_version<>?")
      .bind(now,now-adminIdle,version),
    db.prepare("INSERT INTO admin_sessions VALUES(?,?,?,?,?,?)")
      .bind(await hash(token),config.identity,version,now,now,now+adminLifetime)
  ]);
  return json({ok:true},200,{"Set-Cookie":adminCookie(token,adminLifetime/1000)});
}

async function passwordSession(req,env,config,version,now) {
  const token = req.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-flappy-admin=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!token) return null;
  const digest = await hash(token);
  const session = await env.DB.prepare(`SELECT last_seen_at FROM admin_sessions
    WHERE token_hash=? AND admin_identity=? AND credential_version=? AND expires_at>? AND last_seen_at>?`)
    .bind(digest,config.identity,version,now,now-adminIdle).first();
  if (!session) return null;
  if (session.last_seen_at<=now-60000) {
    await env.DB.prepare("UPDATE admin_sessions SET last_seen_at=? WHERE token_hash=? AND last_seen_at<?")
      .bind(now,digest,now).run();
  }
  return digest;
}

function adminAsset(path,method,salt) {
  check(method==="GET" || method==="HEAD",405,"Phương thức không hợp lệ");
  const asset = ADMIN_ASSETS[path];
  check(asset,404,"Không tìm thấy trang");
  const content = salt ? asset[1].replace("{{ADMIN_SALT}}",salt) : asset[1];
  return new Response(method==="HEAD" ? null : content,{headers:{...adminHeaders,"Content-Type":asset[0]}});
}

async function passwordGate(req,env,url,now) {
  const config = passwordConfig(env);
  const path = url.pathname;
  if (path==="/admin/login") return adminAsset(path,req.method,config.salt);
  if (path==="/admin/login.css" || path==="/admin/login.js") return adminAsset(path,req.method);
  const version = await hash(JSON.stringify([config.identity,env.ADMIN_PASSWORD_HASH]));
  if (path==="/api/admin/auth/login") {
    check(req.method==="POST",405,"Cần dùng POST");
    return loginAdmin(req,env,config,now,version);
  }
  const session = await passwordSession(req,env,config,version,now);
  if (!session && ["/admin","/admin/","/admin/index.html"].includes(path))
    return adminAsset("/admin/login",req.method,config.salt);
  check(session,401,"Phiên quản trị đã hết hạn. Hãy đăng nhập lại.");
  if (path==="/api/admin/auth/logout" || path==="/api/admin/auth/logout-all") {
    check(req.method==="POST",405,"Cần dùng POST");
    await readBody(req,128);
    if (path.endsWith("logout-all"))
      await env.DB.prepare("DELETE FROM admin_sessions WHERE admin_identity=?").bind(config.identity).run();
    else await env.DB.prepare("DELETE FROM admin_sessions WHERE token_hash=?").bind(session).run();
    return json({ok:true},200,{"Set-Cookie":adminCookie("",0)});
  }
  return "password:"+config.identity;
}
