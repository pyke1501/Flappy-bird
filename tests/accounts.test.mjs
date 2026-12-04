import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {database,worker} from "./local-runtime.mjs";

const origin="https://accounts.test";
const password="Mật khẩu fixture 2026";
const replacement="Mật khẩu mới của fixture";
function fixture() {
  const db=database();
  async function call(path,{method="GET",body,cookie,status=200,site=origin,ip="account-fixture",owner}={}) {
    const headers={Origin:site,"CF-Connecting-IP":ip};
    if(cookie) headers.Cookie=cookie;
    if(owner) headers["X-Flappy-Profile"]=owner;
    if(body!==undefined) headers["Content-Type"]="application/json";
    const response=await worker.fetch(new Request(origin+"/api/"+path,{method,headers,body:JSON.stringify(body)}),{DB:db});
    assert.equal(response.status,status,method+" "+path);
    return {data:await response.json(),cookie:response.headers.get("set-cookie")?.split(";")[0],
      cookieHeader:response.headers.get("set-cookie")};
  }
  const post=(path,body,cookie,status,extra)=>call(path,{method:"POST",body,cookie,status,...extra});
  return {db,call,post};
}

test("registration normalizes unique usernames and rolls back the fresh Player ID on failure",async()=>{
  const {db,call,post}=fixture();
  await post("auth/register",{username:"i",password},null,400);
  await post("auth/register",{username:"invalid",password:"1234567"},null,400);
  const {cookie,data,cookieHeader}=await post("auth/register",{username:" ACCT.Test_1 ",password},null,201);
  assert.equal(data.username,"acct.test_1");
  assert.match(cookieHeader,/HttpOnly; Secure; SameSite=Strict; Max-Age=2592000/);
  await post("auth/register",{username:"Acct.TEST_1",password},null,409);
  assert.equal(db.sql.prepare("SELECT COUNT(*) n FROM players").get().n,1);
  const stored=db.sql.prepare("SELECT * FROM player_accounts").get();
  assert.match(stored.password_hash,/^[a-f0-9]{64}$/);
  assert.equal(stored.password_salt.length,32);
  await post("auth/login",{username:"acct.test_1",password:stored.password_hash},null,401);
  const failed=await post("auth/login",{username:"absent",password},null,401);
  assert.deepEqual((await post("auth/login",{username:"acct.test_1",password:replacement},null,401)).data,failed.data);
  db.sql.exec(`CREATE TRIGGER fail_account_session BEFORE INSERT ON player_auth_sessions
    WHEN NEW.expires_at-NEW.created_at=2592000000 BEGIN SELECT RAISE(ABORT,'fixture transaction'); END;`);
  await post("auth/register",{username:"rolled_back",password},null,503);
  assert.equal(db.sql.prepare("SELECT COUNT(*) n FROM players").get().n,1);
  assert.equal((await call("auth/me",{cookie})).data.ownerCode,data.ownerCode);
});

test("one guest upgrade preserves all data, revokes its other sessions and reloads on another device",async()=>{
  const {db,call,post}=fixture();
  const {cookie}=await post("players",{name:"Hồ sơ cũ"},null,201);
  const {data:profile}=await call("profile/me",{cookie});
  const id=profile.id;
  const {data:{code}}=await post("auth/recovery/create",{},cookie,201);
  const device=await post("auth/recovery/restore",{code},null,200);
  const now=Date.now();
  db.sql.prepare("INSERT INTO game_sessions(id,player_id,seed,game_version,started_at,expires_at) VALUES('guest-test-run',?,1,'test',?,?)")
    .run(id,now-10000,now+100000);
  db.sql.prepare("INSERT INTO scores(session_id,player_id,score,duration_ms,achieved_at) VALUES('guest-test-run',?,61,8000,?)").run(id,now);
  const {data:q}=await post("shop/quote",{target:"vietnam-pipe",kind:"item"},cookie,200);
  const {target,kind,version,items,price}=q;
  await post("shop/purchases",{target,kind,version,items,price,key:crypto.randomUUID()},cookie,200);
  await call("shop/equipment",{method:"PUT",body:{revision:0,slots:{pipe:"vietnam-pipe"}},cookie});
  const before=await call("shop/me",{cookie});
  const results=await Promise.all([["upgrade1",cookie],["upgrade2",device.cookie]].map(async([username,key])=>{
    const response=await worker.fetch(new Request(origin+"/api/auth/register",{method:"POST",
      headers:{Origin:origin,Cookie:key,"Content-Type":"application/json"},
      body:JSON.stringify({username,password})}),{DB:db});
    return {status:response.status,data:await response.json(),cookie:response.headers.get("set-cookie")?.split(";")[0]};
  }));
  assert.equal(results.filter(row=>row.status===201).length,1);
  assert.ok(results.some(row=>[401,409].includes(row.status)));
  const upgraded=results.find(row=>row.status===201);
  assert.equal(upgraded.data.ownerCode,profile.publicCode);
  assert.equal(upgraded.data.name,profile.name);
  assert.equal(db.sql.prepare("SELECT COUNT(*) n FROM players").get().n,1);
  for(const old of [cookie,device.cookie]) await call("profile/me",{cookie:old,status:401});
  await post("auth/recovery/restore",{code},null,400);
  const browser=await post("auth/login",{username:upgraded.data.username.toUpperCase(),password},null,200);
  const actual=await call("shop/me",{cookie:browser.cookie});
  assert.deepEqual(actual.data,before.data);
  assert.equal((await call("profile/me",{cookie:browser.cookie})).data.stats.best,61);
  assert.equal((await call("sync/me",{cookie:browser.cookie})).data.progress,61);
  assert.equal(db.sql.prepare(readFileSync("scripts/economy-audit.sql","utf8")).all().length,0);
});

test("password change and one-time recovery rotate every session; logout-all invalidates both devices", async(t)=>{
  const {db,call,post}=fixture();
  const username="reset_user";
  const original=await post("auth/register",{username,password},null,201);
  const second=await post("auth/login",{username,password},null,200);
  const changed=await post("auth/change-password",{currentPassword:password,password:replacement},original.cookie,200);
  await call("profile/me",{cookie:second.cookie,status:401});
  const {data:{code}}=await post("auth/recovery/create",{},changed.cookie,201);
  const requestTime=Date.now();
  t.mock.method(Date,"now",()=>requestTime);
  const {ownerCode}=original.data;
  const ban=db.sql.prepare("UPDATE players SET is_banned=? WHERE id=(SELECT player_id FROM player_profiles WHERE public_code=?)");
  ban.run(1,ownerCode);
  await post("auth/recover",{code,password},null,401);
  ban.run(0,ownerCode);
  await post("auth/recover",{code,password},null,403,{site:"https://other.test"});
  for(let i=0;i<6;i++) await post("auth/recover",{code:"bad",password},null,400,{ip:"recovery-limit"});
  await post("auth/recover",{code,password},null,429,{ip:"recovery-limit"});
  const restored=await post("auth/recover",{code,password},null,200);
  await post("auth/recover",{code,password:replacement},null,401);
  await post("auth/login",{username,password:replacement},null,401);
  await call("profile/me",{cookie:changed.cookie,status:401});
  const other=await post("auth/login",{username,password},null,200);
  await post("auth/logout-all",{},restored.cookie,200);
  await call("profile/me",{cookie:other.cookie,status:401});
  const newSession=await post("auth/login",{username,password},null,200);
  db.sql.exec("UPDATE player_auth_sessions SET expires_at=0 WHERE revoked_at IS NULL");
  await call("profile/me",{cookie:newSession.cookie,status:401});
  assert.deepEqual(db.sql.prepare("SELECT action FROM account_audit_logs ORDER BY id").all().map(row=>row.action),
    ["register","change_password","recover"]);
});

test("authentication enforces rate limits, Origin, owner and guest-switch confirmation",async(t)=>{
  const requestTime=Date.now();
  t.mock.method(Date,"now",()=>requestTime);
  const {db,call,post}=fixture();
  const username="cloud_bound";
  const {cookie:account,data}=await post("auth/register",{username,password},null,201);
  const {cookie:guest}=await post("players",{name:"Guest"},null,201);
  await post("auth/login",{username,password},guest,409);
  await post("auth/login",{username,password,confirm:true},guest,403,{site:"https://else.test"});
  const switched=await post("auth/login",{username,password,confirm:true},guest,200);
  assert.equal(switched.data.ownerCode,data.ownerCode);
  assert.equal((await call("auth/me",{cookie:guest})).data.username,null);
  await call("shop/me",{cookie:guest,owner:data.ownerCode,status:409});
  await call("auth/me",{cookie:guest,owner:data.ownerCode,status:409});
  await call("admin/accounts",{cookie:account,status:403});
  const key=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(username));
  const hex=Buffer.from(key).toString("hex");
  db.sql.prepare("UPDATE rate_limits SET count=10 WHERE key=?").run("account:name:"+hex);
  await post("auth/login",{username,password},null,429);
  assert.ok(await call("shop/me",{cookie:account}));
});
