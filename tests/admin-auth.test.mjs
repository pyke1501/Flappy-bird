import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes,pbkdf2Sync} from "node:crypto";
import {readdirSync,readFileSync} from "node:fs";
import {generateVerifier} from "../scripts/admin-password.mjs";
import {database,worker} from "./local-runtime.mjs";

const host="admin.example.test", origin="https://"+host;
const password=randomBytes(32).toString("hex");
const verifier=generateVerifier(password);
function proof(value) {
  return pbkdf2Sync(value,Buffer.from(verifier.split("$")[2],"hex"),600000,32,"sha256").toString("hex");
}
const username="owner", credentials={username,proof:proof(password)};
function fixture() {
  const env={DB:database(),ADMIN_HOST:host,ADMIN_AUTH_MODE:"password",ADMIN_USERNAME:username,ADMIN_PASSWORD_HASH:verifier};
  function request(path,{body,cookie,site=origin,target=origin,ip="test"}={}) {
    const headers={"CF-Connecting-IP":ip,Origin:site,"Content-Type":"application/json"};
    if (cookie) headers.Cookie=cookie;
    return worker.fetch(new Request(target+path,{headers,method:body ? "POST" : "GET",body:body && JSON.stringify(body)}),env);
  }
  const login=(body=credentials,options={})=>request("/api/admin/auth/login",{body,...options});
  async function signIn(options) {
    const response=await login(credentials,options);
    assert.equal(response.status,200);
    const raw=response.headers.get("set-cookie");
    assert.match(raw,/^__Host-flappy-admin=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=28800$/);
    return raw.split(";")[0];
  }
  return {env,request,login,signIn};
}
const session="/api/admin/auth/session", overview="/api/admin/overview";

test("Admin can issue a single-use account reset ticket and audit it without changing the wallet",async()=>{
  const {env,request,signIn}=fixture();
  const secret=crypto.randomUUID();
  const registered=await request("/api/auth/register",{body:{username:"reset_admin_test",password:secret}});
  assert.equal(registered.status,201);
  const playerCookie=registered.headers.get("set-cookie").split(";")[0];
  const id=env.DB.sql.prepare("SELECT player_id FROM player_accounts WHERE username=?").get("reset_admin_test").player_id;
  const accountApi="/api/admin/accounts";
  assert.equal((await request(accountApi,{cookie:playerCookie})).status,401);
  const cookie=await signIn();
  const originalWallet=env.DB.sql.prepare("SELECT * FROM player_wallets WHERE player_id=?").get(id);
  const {rows}=await (await request(accountApi+"?q=reset_admin",{cookie})).json();
  assert.equal(rows[0].username,"reset_admin_test");
  assert.ok(!Object.hasOwn(rows[0],"password_hash"));
  const reset={id,action:"reset",reason:"Verified fixture owner"};
  assert.equal((await request(accountApi,{cookie,body:reset,site:"https://other.test"})).status,403);
  const issued=await request(accountApi,{cookie,body:reset});
  assert.equal(issued.status,200);
  const {code}=await issued.json();
  assert.match(code,/^FB-RS-/);
  const newPassword=crypto.randomUUID();
  assert.equal((await request("/api/auth/recover",{body:{code,password:newPassword}})).status,200);
  assert.equal((await request("/api/auth/recover",{body:{code,password:newPassword}})).status,401);
  assert.equal((await request("/api/profile/me",{cookie:playerCookie})).status,401);
  const audit=await (await request(accountApi+"?id="+id,{cookie})).json();
  assert.ok(audit.rows.some(row=>row.action==="reset" && row.reason===reset.reason));
  assert.ok(!JSON.stringify(audit).includes(code));
  assert.deepEqual(env.DB.sql.prepare("SELECT * FROM player_wallets WHERE player_id=?").get(id),originalWallet);
});

test("two authenticated admin sessions cannot double-revoke or over-restore a settlement",async()=>{
  const {env,request,signIn}=fixture();
  const first=await signIn(), second=await signIn();
  const db=env.DB.sql, source=crypto.randomUUID();
  db.prepare("INSERT INTO players VALUES('bird','Fixture',?,1,1,0)").run(crypto.randomUUID());
  db.prepare("INSERT INTO game_sessions(id,player_id,seed,game_version,started_at,expires_at) VALUES(?,'bird',1,'test',1,999999)").run(source);
  db.prepare("INSERT INTO scores VALUES(?,'bird',50,100,100,'verified')").run(source);
  const preview=async()=> (await request("/api/admin/economy/settlements/"+source,{cookie:first})).json();
  for(const [action,balance,xp] of [["revoke",0,0],["restore",345,105]]){
    const p=await preview();assert.equal(p.afterBalance,balance);
    const path="/api/admin/economy/"+action;
    const body={sessionId:source,revision:p.revision,reason:"Đối soát fixture",operationId:crypto.randomUUID()};
    assert.equal((await request(path,{cookie:first,body:{...body,coins:500}})).status,400);
    assert.equal((await request(path,{cookie:first,body,site:"https://other.test"})).status,403);
    const requests=[body,{...body,operationId:crypto.randomUUID()}];
    const results=await Promise.all(requests.map((b,i)=>request(path,{body:b,cookie:[first,second][i]})));
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    const committed=requests[results.findIndex(r=>r.status===200)];
    assert.equal((await request(path,{body:committed,cookie:first})).status,200);
    const w=db.prepare("SELECT balance,total_xp FROM player_wallets").get();
    assert.deepEqual(Object.values(w),[balance,xp]);
    assert.equal(db.prepare("SELECT count(*) AS n FROM economy_operations WHERE action=?").get(action).n,1);
    assert.deepEqual(db.prepare(readFileSync("scripts/economy-audit.sql","utf8")).all(),[]);
  }
});

test("password gate protects host, assets, modes and API with no-store",async()=>{
  const {env,request,login}=fixture();
  const page=await request("/admin/");
  assert.match(await page.text(),/Flappy Bird Admin/);
  assert.match(page.headers.get("Content-Security-Policy"),/default-src 'none'/);
  for (const path of [overview,session,"/admin/admin.js","/api/admin/audit-logs"])
    for (const cookie of [undefined,"__Host-flappy="+randomBytes(32).toString("hex"),"__Host-flappy-admin="+randomBytes(32).toString("hex")]) {
      const response=await request(path,{cookie});
      assert.equal(response.status,401);
      assert.equal(response.headers.get("Cache-Control"),"no-store");
    }
  for (const target of ["http://"+host,"https://other.test","https://deployment.flappy-bird-bfw.pages.dev"])
    assert.equal((await request("/admin/login",{target})).status,403);
  for (const [key,value] of [["ADMIN_AUTH_MODE","access"],["ADMIN_AUTH_MODE",""],["ADMIN_AUTH_MODE","other"],
    ["ADMIN_HOST",""],["ADMIN_USERNAME",""],["ADMIN_PASSWORD_HASH",""],["ADMIN_PASSWORD_HASH","malformed"]]) {
    const previous=env[key]; env[key]=value;
    assert.equal((await login()).status,403);
    env[key]=previous;
  }
  assert.equal((await login(credentials,{site:"https://other.test"})).status,403);
  assert.equal((await login({large:"x".repeat(2000)})).status,413);
});

test("credentials, fixation, password rotation, logout and expiration",async()=>{
  const {env,request,login,signIn}=fixture();
  const wrongName=await login({...credentials,username:"O'Brien<test>"});
  const wrongPassword=await login({username,proof:proof(randomBytes(16).toString("hex"))});
  assert.equal(wrongName.status,401); assert.equal(wrongPassword.status,401);
  assert.equal(await wrongName.text(),await wrongPassword.text());
  const fixed="__Host-flappy-admin="+randomBytes(32).toString("hex");
  const first=await signIn({cookie:fixed}), second=await signIn({cookie:first});
  assert.ok(first!==fixed && second!==first);
  assert.equal((await request(session,{cookie:fixed})).status,401);
  assert.deepEqual(await (await request(session,{cookie:first})).json(),{actor:"password:owner",mode:"password"});
  const db=env.DB.sql;
  assert.ok(db.prepare("SELECT token_hash FROM admin_sessions").all().every(r=>!first.includes(r.token_hash) && !second.includes(r.token_hash)));
  const logout=(cookie,all=false,site=origin)=>request("/api/admin/auth/logout"+(all?"-all":""),{body:{},cookie,site});
  assert.equal((await logout(first,true,"https://other.test")).status,403);
  assert.equal((await logout(first)).status,200);
  assert.equal((await request(overview,{cookie:first})).status,401);
  assert.equal((await request(overview,{cookie:second})).status,200);
  const third=await signIn();
  assert.equal((await logout(second,true)).status,200);
  for (const cookie of [second,third]) assert.equal((await request(session,{cookie})).status,401);
  for (const kind of ["idle","absolute","rotation"]) {
    const cookie=await signIn({ip:kind});
    if (kind==="rotation") env.ADMIN_PASSWORD_HASH=generateVerifier(crypto.randomUUID());
    else {
      db.exec("UPDATE admin_sessions SET created_at=0");
      db.exec(kind==="idle" ? "UPDATE admin_sessions SET last_seen_at=1" : "UPDATE admin_sessions SET expires_at=1");
    }
    assert.equal((await request(overview,{cookie})).status,401);
  }
});

test("IP and account reservations bound concurrent attempts and expire",async()=>{
  const {env,login}=fixture();
  const invalid={...credentials,proof:"0".repeat(64)};
  const burst=await Promise.all(Array.from({length:7},()=>login(invalid)));
  assert.equal(burst.filter(r=>r.status===401).length,5);
  assert.equal(burst.filter(r=>r.status===429).length,2);
  for(let i=0;i<10;i++) assert.equal((await login(invalid,{ip:String(i)})).status,401);
  assert.equal((await login(credentials,{ip:"new"})).status,429);
  env.DB.sql.exec("UPDATE admin_login_limits SET until_at=0");
  assert.equal((await login()).status,200);
});

test("password actor reaches existing audit trigger and safely stores literal reason",async()=>{
  const {env,request,signIn}=fixture();
  const cookie=await signIn();
  const player=await request("/api/players",{body:{name:"Test bird"}});
  assert.equal(player.status,201);
  const id=env.DB.sql.prepare("SELECT id FROM players").get().id;
  const reason="O'Brien <test>";
  const response=await request("/api/admin/players/"+id+"/ban",{cookie,body:{reason,requestId:crypto.randomUUID()}});
  assert.equal(response.status,200);
  const log=await (await request("/api/admin/audit-logs",{cookie})).json();
  assert.equal(log.rows[0].actor,"password:owner"); assert.equal(log.rows[0].reason,reason);
  assert.equal(env.DB.sql.prepare("SELECT is_banned FROM players").get().is_banned,1);
});

test("build excludes fixture secrets and auth code has no application logging or HTML injection sinks",()=>{
  for (const file of readdirSync("web-build",{recursive:true,withFileTypes:true})) {
    if (!file.isFile()) continue;
    const content=readFileSync(file.parentPath+"/"+file.name,"utf8");
    for (const secret of [credentials.proof,password,verifier]) assert.ok(!content.includes(secret));
    assert.doesNotMatch(content,/pbkdf2-sha256\$600000\$[a-f0-9]{32}\$[a-f0-9]{64}/);
  }
  for (const file of ["admin-password.mjs","worker.mjs","admin.mjs","admin.js","login.js"]) {
    const source=readFileSync("server/"+file,"utf8");
    assert.doesNotMatch(source,/console\.|\.innerHTML\s*=|insertAdjacentHTML|document\.write\(/);
  }
});
