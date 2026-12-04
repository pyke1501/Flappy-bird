const accountDays = 30;
const passwordScheme = "pbkdf2-sha512-chain3-v1";
const accountEncoder = new TextEncoder();
const accountCredentials = "player_id,username,password_salt,password_hash,password_scheme";
const accountFailure = "Tên đăng nhập, mật khẩu hoặc mã khôi phục không hợp lệ.";
const accountPublic = new Set(["register","login","recover","logout"]);
const accountPaths = new Set([...accountPublic,"me","change-password","logout-all"]);

function accountUsername(value) {
  const name = typeof value==="string" ? value.trim() : "";
  check(/^[A-Za-z0-9_.]{3,24}$/.test(name),400,"Tên đăng nhập cần 3–24 ký tự a–z, 0–9, dấu chấm hoặc gạch dưới.");
  return name.toLowerCase();
}

function accountPassword(value) {
  check(typeof value==="string" && value.isWellFormed() && [...value].length>=8 &&
    accountEncoder.encode(value).length<=1024,400,"Mật khẩu cần ít nhất 8 ký tự và tối đa 1.024 byte.");
  return value;
}

async function accountHash(password,salt) {
  let material = accountEncoder.encode(password);
  // Use three independently salted stages to stay within the Workers per-call iteration cap.
  for(let stage=0;stage<3;stage++) {
    const key=await crypto.subtle.importKey("raw",material,"PBKDF2",false,["deriveBits"]);
    material=new Uint8Array(await crypto.subtle.deriveBits({
      name:"PBKDF2",hash:"SHA-512",iterations:100000,salt:accountEncoder.encode(salt+":"+stage)
    },key,256));
  }
  return Array.from(material,byte=>byte.toString(16).padStart(2,"0")).join("");
}

async function matchAccountPassword(password,account) {
  const candidate=await accountHash(password,account?.password_salt ?? "00000000000000000000000000000000");
  const expected=account?.password_hash ?? "0".repeat(64);
  const left=accountEncoder.encode(candidate), right=accountEncoder.encode(expected);
  if(crypto.subtle.timingSafeEqual) return crypto.subtle.timingSafeEqual(left,right);
  let differences=0;
  for(let index=0;index<64;index++) differences |= left[index]^right[index];
  return differences===0;
}

const accountSessionInsert = `INSERT INTO player_auth_sessions
 (player_id,credential_hash,created_at,last_seen_at,expires_at)
 SELECT a.player_id,?,?,?,? FROM player_accounts a JOIN players p ON p.id=a.player_id
 WHERE a.player_id=? AND a.password_salt=? AND a.password_hash=? AND p.is_banned=0
 AND (SELECT COUNT(*) FROM player_auth_sessions s WHERE s.player_id=a.player_id
 AND s.revoked_at IS NULL AND s.expires_at>?)<100
 RETURNING player_id`;

async function accountSession(db,id,salt,digest,now) {
  const token=randomHex(32);
  const credentialHash=await hash(token);
  return {credentialHash,cookie:sessionCookie(token,accountDays*86400),insert:db.prepare(accountSessionInsert)
    .bind(credentialHash,now,now,now+accountDays*dayMs,id,salt,digest,now)};
}

async function accountSummary(db,id) {
  return db.prepare(`SELECT p.display_name AS name,f.public_code AS ownerCode,
    a.username,a.created_at AS registeredAt,a.last_login_at AS lastLoginAt,
    EXISTS(SELECT 1 FROM player_recovery_credentials r WHERE r.player_id=p.id) AS recoveryConfigured
    FROM players p JOIN player_profiles f ON f.player_id=p.id
    LEFT JOIN player_accounts a ON a.player_id=p.id WHERE p.id=?`).bind(id).first();
}

async function registerAccount(db,player,now,ip,body) {
  await rate(db,"account:register:"+ip,now,5);
  const username=accountUsername(body.username), password=accountPassword(body.password);
  const id=player?.id ?? crypto.randomUUID();
  const salt=randomHex(16), digest=await accountHash(password,salt);
  const session=await accountSession(db,id,salt,digest,now);
  const writes=[];
  if(!player) {
    writes.push(db.prepare("INSERT INTO players(id,display_name,credential_hash,created_at,updated_at) VALUES(?,?,?,?,?)")
      .bind(id,username,await hash(randomHex(32)),now,now));
  }
  writes.push(db.prepare(`INSERT INTO player_accounts SELECT p.id,?,?,?,?,?,?,?
    FROM players p WHERE p.id=? AND p.is_banned=0 AND (? IS NULL OR EXISTS
      (SELECT 1 FROM player_auth_sessions s WHERE s.id=? AND s.player_id=p.id AND s.revoked_at IS NULL AND s.expires_at>?))
    ON CONFLICT DO NOTHING RETURNING player_id`).bind(username,salt,digest,passwordScheme,now,now,now,id,
      player?.device_id ?? null,player?.device_id ?? null,now));
  if(!player) {
    // A duplicate username must fail the batch, including creation of the fresh Player ID.
    writes[writes.length-1]=db.prepare("INSERT INTO player_accounts VALUES(?,?,?,?,?,?,?,?)")
      .bind(id,username,salt,digest,passwordScheme,now,now,now);
  }
  let results;
  try { results=await db.batch([...writes,session.insert]); }
  catch(error) {
    if(/UNIQUE constraint failed: player_accounts\.username/i.test(String(error))) {
      throw new ApiError(409,"Không thể sử dụng tên đăng nhập này.");
    }
    throw error;
  }
  check(results.at(-1).results[0]?.player_id===id,409,"Không thể đăng ký. Tên hoặc hồ sơ đã được sử dụng.");
  return json(await accountSummary(db,id),201,{"Set-Cookie":session.cookie});
}

async function loginAccount(db,player,now,ip,body) {
  await rate(db,"account:login:"+ip,now,12);
  const username=accountUsername(body.username), password=accountPassword(body.password);
  const loginKey=await hash(username);
  await rate(db,"account:name:"+loginKey,now,10);
  const account=await db.prepare(`SELECT ${accountCredentials},p.is_banned FROM player_accounts
    JOIN players p ON p.id=player_id WHERE username=?`).bind(username).first();
  const matches=await matchAccountPassword(password,account);
  if(!account || account.is_banned || account.password_scheme!==passwordScheme || !matches) {
    await db.prepare(`INSERT INTO account_login_failures VALUES(?,?,1,?)
      ON CONFLICT(login_key) DO UPDATE SET player_id=excluded.player_id,failures=failures+1,last_failed_at=excluded.last_failed_at`)
      .bind(loginKey,account?.player_id ?? null,now).run();
    throw new ApiError(401,accountFailure);
  }
  check(!player || player.id===account.player_id || body.confirm===true,409,
    "Tài khoản đăng nhập sẽ thay hồ sơ đang dùng trên thiết bị này. Hai hồ sơ vẫn tách biệt.");
  const session=await accountSession(db,account.player_id,account.password_salt,account.password_hash,now);
  const createdSession="EXISTS(SELECT 1 FROM player_auth_sessions WHERE credential_hash=?)";
  const [created]=await db.batch([session.insert,db.prepare(`UPDATE player_accounts SET last_login_at=?
    WHERE player_id=? AND ${createdSession}`).bind(now,account.player_id,session.credentialHash),
    db.prepare(`UPDATE player_auth_sessions SET revoked_at=? WHERE id=? AND player_id=? AND ${createdSession}`)
      .bind(now,player?.device_id ?? null,account.player_id,session.credentialHash)]);
  check(created.results[0]?.player_id===account.player_id,409,"Không thể tạo phiên. Hãy thử lại hoặc thu hồi phiên trên thiết bị khác.");
  return json(await accountSummary(db,account.player_id),200,{"Set-Cookie":session.cookie});
}

async function rotateAccountPassword(db,player,now,ip,body,recover) {
  await rate(db,"account:password:"+ip,now,6);
  const password=accountPassword(body.password);
  let account, recoveryHash;
  if(recover) {
    check(typeof body.code==="string" && /^FB-(?:RK|RS)-[A-Za-z0-9_-]{32}$/.test(body.code),400,accountFailure);
    recoveryHash=await hash(body.code);
    account=await db.prepare(`SELECT ${accountCredentials} FROM player_accounts a JOIN players p ON p.id=a.player_id
      WHERE p.is_banned=0 AND (EXISTS(SELECT 1 FROM player_recovery_credentials r WHERE r.player_id=a.player_id AND recovery_hash=?)
      OR EXISTS(SELECT 1 FROM account_reset_tickets r WHERE r.player_id=a.player_id AND token_hash=? AND expires_at>?))`)
      .bind(recoveryHash,recoveryHash,now).first();
    check(account,401,accountFailure);
    check(!player || player.id===account.player_id || body.confirm===true,409,
      "Xác nhận chuyển từ hồ sơ đang dùng sang tài khoản khôi phục.");
  } else {
    await rate(db,"account:change:"+player.id,now,6);
    account=await db.prepare("SELECT "+accountCredentials+" FROM player_accounts WHERE player_id=?").bind(player.id).first();
    const matched=await matchAccountPassword(accountPassword(body.currentPassword),account);
    check(account && matched && account.password_scheme===passwordScheme,401,accountFailure);
  }
  const id=account.player_id, salt=randomHex(16), digest=await accountHash(password,salt);
  const session=await accountSession(db,id,salt,digest,now);
  const guard=recover
    ? `(EXISTS(SELECT 1 FROM player_recovery_credentials WHERE player_id=? AND recovery_hash=?)
        OR EXISTS(SELECT 1 FROM account_reset_tickets WHERE player_id=? AND token_hash=? AND expires_at>?))`
    : "EXISTS(SELECT 1 FROM player_auth_sessions WHERE id=? AND player_id=? AND revoked_at IS NULL AND expires_at>?)";
  const params=recover ? [id,recoveryHash,id,recoveryHash,now] : [player.device_id,id,now];
  const [updated,created]=await db.batch([
    db.prepare(`UPDATE player_accounts SET password_salt=?,password_hash=?,password_changed_at=?,last_login_at=?
      WHERE player_id=? AND password_salt=? AND EXISTS(SELECT 1 FROM players WHERE id=? AND is_banned=0) AND ${guard}
      RETURNING player_id`)
      .bind(salt,digest,now,now,id,account.password_salt,id,...params),
    session.insert,
    db.prepare(`INSERT INTO account_audit_logs(player_id,actor,action,created_at)
      SELECT ?,'player',?,? WHERE EXISTS(SELECT 1 FROM player_auth_sessions WHERE credential_hash=?)`)
      .bind(id,recover?"recover":"change_password",now,session.credentialHash),
  ]);
  check(updated.results[0]?.player_id===id && created.results[0]?.player_id===id,401,accountFailure);
  return json(await accountSummary(db,id),200,{"Set-Cookie":session.cookie});
}

async function accountsApi(db,player,now,ip,path,method,body) {
  if(path==="me" && method==="GET") return json(player ? await accountSummary(db,player.id) : {username:null,ownerCode:null});
  check(method==="POST",405,"Phương thức không hợp lệ");
  if(path==="register") return registerAccount(db,player,now,ip,body);
  if(path==="login") return loginAccount(db,player,now,ip,body);
  if(path==="recover") return rotateAccountPassword(db,player,now,ip,body,true);
  if(path==="change-password") {
    check(player,401,"Cần đăng nhập.");
    return rotateAccountPassword(db,player,now,ip,body,false);
  }
  if(path==="logout-all") check(player,401,"Cần đăng nhập.");
  if(player) {
    const suffix=path==="logout-all" ? "" : " AND id=?";
    await db.prepare("UPDATE player_auth_sessions SET revoked_at=? WHERE player_id=? AND revoked_at IS NULL"+suffix)
      .bind(now,player.id,...(suffix ? [player.device_id] : [])).run();
  }
  return json({ok:true},200,{"Set-Cookie":sessionCookie("",0)});
}

async function adminAccounts(req,db,url,actor,now) {
  if(req.method==="GET") {
    const target=url.searchParams.get("id");
    if(target) {
      const {results}=await db.prepare(`SELECT action,actor,reason,created_at FROM account_audit_logs
        WHERE player_id=? ORDER BY id DESC LIMIT 50`).bind(target).all();
      return json({rows:results});
    }
    const term=(url.searchParams.get("q") ?? "").trim().slice(0,48);
    const page=pageNumber(url);
    const [summary,list]=await db.batch([
      db.prepare(`SELECT COUNT(*) AS players,SUM(a.player_id IS NOT NULL) AS registered
        FROM players p LEFT JOIN player_accounts a ON a.player_id=p.id`),
      db.prepare(`SELECT p.id,p.display_name AS name,p.is_banned AS locked,a.username,
        a.created_at AS registeredAt,a.last_login_at AS lastLoginAt,
        (SELECT COUNT(*) FROM player_auth_sessions s WHERE s.player_id=p.id AND s.revoked_at IS NULL AND s.expires_at>?) AS sessions,
        COALESCE((SELECT SUM(f.failures) FROM account_login_failures f WHERE f.player_id=p.id),0) AS failures
        FROM players p LEFT JOIN player_accounts a ON a.player_id=p.id
        WHERE instr(lower(p.display_name),lower(?))>0 OR instr(a.username,lower(?))>0
        ORDER BY a.created_at DESC,p.created_at DESC,p.id LIMIT 21 OFFSET ?`).bind(now,term,term,(page-1)*20)
    ]);
    return json({summary:summary.results[0],rows:list.results.slice(0,20),hasMore:list.results.length>20});
  }
  check(req.method==="POST",405,"Phương thức không hợp lệ");
  const body=await readBody(req,2048);
  const reason=typeof body.reason==="string" ? body.reason.trim() : "";
  const {id,action}=body;
  check(typeof id==="string" && /^[0-9a-f-]{36}$/.test(id) &&
    ["revoke","lock","unlock","reset"].includes(action) && reason.length>=3 && reason.length<=200 &&
    !/[\p{Cc}\p{Cf}]/u.test(reason),400,"Cần chọn tài khoản và ghi lý do hợp lệ.");
  check(await db.prepare("SELECT 1 FROM player_accounts WHERE player_id=?").bind(id).first(),404,"Không tìm thấy tài khoản.");
  const writes=[];
  let code;
  if(action==="lock" || action==="unlock") {
    writes.push(db.prepare("UPDATE players SET is_banned=?,updated_at=? WHERE id=?").bind(Number(action==="lock"),now,id));
  }
  if(action==="revoke" || action==="lock") {
    writes.push(db.prepare("UPDATE player_auth_sessions SET revoked_at=? WHERE player_id=? AND revoked_at IS NULL").bind(now,id));
  }
  if(action==="reset") {
    code="FB-RS-"+base64url(crypto.getRandomValues(new Uint8Array(24)));
    writes.push(db.prepare(`INSERT INTO account_reset_tickets VALUES(?,?,?) ON CONFLICT(player_id)
      DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at`).bind(id,await hash(code),now+15*60000));
  }
  writes.push(db.prepare("INSERT INTO account_audit_logs(player_id,actor,action,reason,created_at) VALUES(?,?,?,?,?)")
    .bind(id,actor,action,reason,now));
  await db.batch(writes);
  return json({ok:true,...(code ? {code,expiresAt:now+15*60000} : {})});
}
