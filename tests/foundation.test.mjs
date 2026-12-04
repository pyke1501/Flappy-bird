import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {worker,Flight,periodStart,database} from "./local-runtime.mjs";

const host = "https://flappy.test";
const cookie = response => response.headers.get("Set-Cookie")?.split(";")[0];
const sha = async text => Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))).toString("hex");
function request(db,path,{method="GET",body,auth,origin=host,ip="test",env={},target=host,token}={}) {
  const headers = {"Content-Type":"application/json","CF-Connecting-IP":ip};
  if (origin) headers.Origin = origin;
  if (auth) headers.Cookie = auth;
  if (token) headers["Cf-Access-Jwt-Assertion"] = token;
  return worker.fetch(new Request(target+path,{method,headers,body:body===undefined ? undefined : JSON.stringify(body)}),{DB:db,...env});
}
const get = (db,path,auth) => request(db,"/api/"+path,{auth});
const post = (db,path,auth,body={},extra={}) => request(db,"/api/"+path,{method:"POST",auth,body,...extra});
async function create(db,name="Chim Việt") {
  const result = await post(db,"players",null,{name});
  assert.equal(result.status,201);
  return cookie(result);
}
async function profile(db,auth) { return (await get(db,"profile/me",auth)).json(); }
function seedScore(db,id,score,at,duration=1234) {
  const session = crypto.randomUUID();
  db.sql.prepare("INSERT INTO game_sessions(id,player_id,seed,game_version,started_at,expires_at) VALUES(?,?,1,'test',?,?)")
    .run(session,id,at-duration,at+1);
  db.sql.prepare("INSERT INTO scores(session_id,player_id,score,duration_ms,achieved_at) VALUES(?,?,?,?,?)")
    .run(session,id,score,duration,at);
  return session;
}

test("additive migration preserves legacy credential, leaderboard, scores and bans",async()=>{
  const db = database(false);
  const now = Date.now();
  const secret = "a".repeat(64);
  db.sql.prepare("INSERT INTO players VALUES(?,?,?,?,?,0)").run("old","Chim Cũ",await sha(secret),now-100000,now);
  db.sql.prepare("INSERT INTO players VALUES(?,?,?,?,?,1)").run("locked","Khóa",await sha("b".repeat(64)),now-200000,now);
  seedScore(db,"old",22,now-500);
  seedScore(db,"old",5,now-1500);
  const ranks = db.sql.prepare("SELECT * FROM period_bests ORDER BY period").all();
  db.sql.exec(readFileSync("migrations/0003_foundation.sql","utf8"));
  db.sql.exec(readFileSync("migrations/0004_admin_auth.sql","utf8"));
  db.sql.exec(readFileSync("migrations/0005_economy.sql","utf8"));
  db.sql.exec(readFileSync("migrations/0006_cosmetics.sql","utf8"));
  db.sql.exec(readFileSync("migrations/0007_accounts.sql","utf8"));
  const auth = "__Host-flappy="+secret;
  const rows = await Promise.all([profile(db,auth),profile(db,auth)]);
  for (const p of rows) {
    assert.equal(p.id,"old");
    assert.equal(p.name,"Chim Cũ");
    assert.match(p.publicCode,/^FB-[0-9A-F]{24}$/);
    assert.equal(p.stats.total,27);
    assert.equal(p.stats.runs,2);
    assert.equal(p.ranks.all,1);
    assert.equal(p.recoveryConfigured,0);
    assert.doesNotMatch(JSON.stringify(p),/credential|recoveryHash/);
  }
  assert.equal(rows[0].publicCode,rows[1].publicCode);
  assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM player_auth_sessions WHERE player_id='old'").get().n,1);
  assert.deepEqual(db.sql.prepare("SELECT * FROM period_bests ORDER BY period").all(),ranks);
  assert.equal(db.sql.prepare("SELECT is_banned FROM players WHERE id='locked'").get().is_banned,1);
  assert.equal((await request(db,"/api/players/me",{method:"PATCH",auth,body:{name:"Đại Bàng"}})).status,200);
  assert.equal((await profile(db,auth)).publicCode,rows[0].publicCode);
  assert.equal((await get(db,"profile/history",null)).status,401);
  const other = await create(db,"Người Khác");
  assert.deepEqual((await (await get(db,"profile/history?player_id=old",other)).json()).rows,[]);
});

test("verified statistics count zero, respect Vietnam boundaries and track hide/restore",async()=>{
  const db = database();
  const auth = await create(db);
  const {id} = await profile(db,auth);
  const actualNow = Date.now;
  const monday = Date.parse("2026-12-06T17:00:00Z");
  const now = monday+60000;
  Date.now = () => now;
  try {
    seedScore(db,id,0,monday,1000);
    const show = seedScore(db,id,25,monday+10,3000);
    seedScore(db,id,10,monday-1,2000);
    seedScore(db,id,100,monday-8*86400000,4000);
    seedScore(db,id,50,monday-31*86400000,5000);
    const stat = async period => (await (await get(db,"profile/stats?days=30&period="+period,auth)).json());
    assert.equal(periodStart("weekly",now),monday);
    assert.equal((await stat("daily")).stats.runs,2);
    const weekly = await stat("weekly");
    assert.deepEqual(weekly.stats,{runs:2,total:25,best:25,average:12.5,durationMs:4000,atLeast10:1,atLeast25:1,atLeast50:0,atLeast100:0});
    assert.equal(weekly.series.length,30);
    assert.equal(weekly.series.at(-1).runs,2);
    assert.equal(weekly.series.at(-2).best,10);
    assert.equal((await stat("7d")).stats.runs,3);
    assert.equal((await stat("30d")).stats.runs,4);
    assert.equal((await stat("all")).stats.runs,5);
    db.sql.prepare("UPDATE scores SET verification_status='hidden' WHERE session_id=?").run(show);
    assert.equal((await stat("daily")).stats.best,0);
    db.sql.prepare("UPDATE scores SET verification_status='verified' WHERE session_id=?").run(show);
    assert.equal((await stat("daily")).stats.best,25);
    const history = await (await get(db,"profile/history",auth)).json();
    assert.deepEqual(history.rows.slice(0,2).map(r=>r.score),[25,0]);
  } finally { Date.now = actualNow; }
});

test("replay zero duration and duplicates keep statistics consistent",async()=>{
  const db = database();
  const auth = await create(db);
  const run = await (await post(db,"game/start",auth)).json();
  db.sql.prepare("UPDATE game_sessions SET started_at=started_at-90000 WHERE id=?").run(run.session);
  const flight = Flight.create(run.seed);
  while (!flight.crash) Flight.step(flight);
  const body = {session:run.session,ticks:flight.ticks,flaps:[]};
  const results = await Promise.all([post(db,"game/finish",auth,body),post(db,"game/finish",auth,body)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal((await profile(db,auth)).stats.durationMs,Math.round(flight.ticks*1000/60));
  assert.equal((await profile(db,auth)).stats.runs,1);
  const rejected = await (await post(db,"game/start",auth)).json();
  assert.equal((await post(db,"game/finish",auth,{session:rejected.session,ticks:0,flaps:[]})).status,422);
  assert.equal((await profile(db,auth)).stats.runs,1);
});

test("recovery rotation, revoked devices, confirmation, bans, rate and origin",async(t)=>{
  const db = database();
  const a = await create(db);
  const b = await create(db,"Chim Xanh");
  const owner = await profile(db,a);
  assert.equal((await post(db,"auth/recovery/create",a,{}, {origin:"https://other.test"})).status,403);
  assert.equal((await post(db,"auth/recovery/create",a,{}, {origin:null})).status,403);
  assert.equal((await post(db,"auth/recovery/create",a,{padding:"x".repeat(4200)})).status,413);
  const issued = await post(db,"auth/recovery/create",a);
  assert.equal(issued.status,201);
  assert.equal(issued.headers.get("Cache-Control"),"no-store");
  const {code} = await issued.json();
  assert.match(code,/^FB-RK-[\w-]{32}$/);
  assert.equal(db.sql.prepare("SELECT recovery_hash FROM player_recovery_credentials").get().recovery_hash,await sha(code));
  assert.equal((await post(db,"auth/recovery/restore",b,{code})).status,409);
  const restored = await post(db,"auth/recovery/restore",b,{code,confirm:true});
  assert.equal(restored.status,200);
  assert.match(restored.headers.get("Set-Cookie"),/HttpOnly; Secure; SameSite=Strict/);
  const second = cookie(restored);
  assert.equal((await profile(db,second)).id,owner.id);
  assert.notEqual((await profile(db,b)).id,owner.id);
  const devices = (await (await get(db,"auth/devices",second)).json()).rows;
  assert.equal(devices.length,2);
  const other = devices.find(d=>!d.current);
  assert.equal((await post(db,"auth/devices/revoke",b,{id:other.id})).status,404);
  assert.equal((await post(db,"auth/devices/revoke",second,{id:other.id})).status,200);
  assert.equal((await get(db,"players/me",a)).status,401);
  const rotated = await (await post(db,"auth/recovery/create",second)).json();
  assert.notEqual(rotated.code,code);
  assert.equal((await post(db,"auth/recovery/restore",null,{code})).status,400);
  const third = cookie(await post(db,"auth/recovery/restore",null,{code:rotated.code}));
  assert.ok(third);
  assert.equal((await post(db,"auth/devices/revoke-others",second)).status,200);
  assert.equal((await get(db,"players/me",third)).status,401);
  db.sql.prepare("UPDATE players SET is_banned=1 WHERE id=?").run(owner.id);
  assert.equal((await post(db,"auth/recovery/restore",null,{code:rotated.code})).status,400);
  db.sql.prepare("UPDATE players SET is_banned=0 WHERE id=?").run(owner.id);
  assert.equal((await post(db,"auth/recovery/revoke",second)).status,200);
  assert.equal((await post(db,"auth/recovery/restore",null,{code:rotated.code})).status,400);
  // Hold requests in the same fixed-minute window, then exercise the rollover separately.
  const minuteMs = 60_000;
  let requestTime = Math.floor(Date.now()/minuteMs)*minuteMs+minuteMs-1;
  t.mock.method(Date,"now",()=>requestTime);
  for (let i=0;i<8;i++) assert.equal((await post(db,"auth/recovery/restore",null,{code:"bad"},{ip:"limited"})).status,400);
  assert.equal((await post(db,"auth/recovery/restore",null,{code:"bad"},{ip:"limited"})).status,429);
  requestTime++;
  assert.equal((await post(db,"auth/recovery/restore",null,{code:"bad"},{ip:"limited"})).status,400);
  for (let i=0;i<8;i++) {
    assert.equal((await post(db,"auth/recovery/restore",second,{code:"bad"},{ip:"device-"+i})).status,400);
  }
  assert.equal((await post(db,"auth/recovery/restore",second,{code:"bad"},{ip:"device-9"})).status,429);
  assert.equal((await post(db,"auth/logout",second)).status,200);
  assert.equal((await get(db,"players/me",second)).status,401);
});

test("sync validates fields and ownership, merges unlocks and serializes revisions",async()=>{
  const db = database();
  const a = await create(db);
  const other = await create(db,"Tài Khoản Khác");
  const code = (await (await post(db,"auth/recovery/create",a)).json()).code;
  const b = cookie(await post(db,"auth/recovery/restore",null,{code}));
  const initial = await (await get(db,"sync/state",a)).json();
  const data = {schemaVersion:1,revision:initial.revision,ownerCode:initial.ownerCode,
    progress:17,unlocked:["bird:pilot"],equipment:{bird:"pilot"}};
  assert.equal((await post(db,"sync/state",other,data)).status,409);
  assert.equal((await post(db,"sync/state",a,{...data,score:999})).status,400);
  assert.equal((await post(db,"sync/state",a,{...data,unlocked:["bird:made-up"]})).status,400);
  assert.equal((await post(db,"sync/state",a,{...data,progress:"50"})).status,400);
  assert.equal((await post(db,"sync/state",a,{...data,equipment:{background:"nebula"}})).status,400);
  const delta = {...data,progress:21,unlocked:["pipe:steel"],equipment:{pipe:"steel"}};
  const writes = await Promise.all([post(db,"sync/state",a,data),post(db,"sync/state",b,delta)]);
  assert.deepEqual(writes.map(r=>r.status).sort(),[200,409]);
  const conflict = await writes.find(r=>r.status===409).json();
  const retry = writes[0].status===409 ? data : delta;
  assert.equal((await post(db,"sync/state",b,{...retry,revision:conflict.state.revision})).status,200);
  const merged = await (await get(db,"sync/state",a)).json();
  assert.equal(merged.revision,2);
  assert.equal(merged.progress,21);
  assert.ok(merged.unlocked.includes("pipe:steel"));
  assert.ok(merged.unlocked.includes("bird:pilot"));
  assert.deepEqual(merged.equipment,{bird:"pilot",pipe:"steel",background:"auto"});
  assert.equal(merged.source,"legacy");
  assert.equal((await profile(db,a)).stats.total,0);
  assert.equal((await (await get(db,"sync/state",other)).json()).progress,0);
});

test("Access authenticates admin paths and atomic audited moderation is idempotent",async()=>{
  const db = database();
  const auth = await create(db);
  const owner = await profile(db,auth);
  const score = seedScore(db,owner.id,25,Date.now());
  const issuer = "https://local-test.cloudflareaccess.com";
  const env = {ADMIN_AUTH_MODE:"access",ADMIN_HOST:"flappy.test",ACCESS_ISSUER:issuer,ACCESS_AUD:"foundation",ADMIN_EMAILS:"owner@example.test"};
  const alg = {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256",modulusLength:2048,publicExponent:new Uint8Array([1,0,1])};
  const pair = await crypto.subtle.generateKey(alg,true,["sign","verify"]);
  const key = {...await crypto.subtle.exportKey("jwk",pair.publicKey),kid:"test"};
  const realFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.equal(url,issuer+"/cdn-cgi/access/certs");
    return Response.json({keys:[key]});
  };
  const enc = obj => Buffer.from(JSON.stringify(obj)).toString("base64url");
  async function sign(claims = {},corrupt = false) {
    const now = Math.floor(Date.now()/1000);
    const signed = enc({alg:"RS256",kid:"test"})+"."+enc({iss:issuer,aud:["foundation"],exp:now+300,nbf:now-1,
      email:"owner@example.test",...claims});
    const signature = Buffer.from(await crypto.subtle.sign(alg,pair.privateKey,new TextEncoder().encode(signed)));
    if (corrupt) signature[0] ^= 1;
    return signed+"."+signature.toString("base64url");
  }
  try {
    const token = await sign();
    const admin = (path,opts={}) => request(db,path,{token,env,...opts});
    assert.equal((await request(db,"/admin/",{token})).status,403);
    assert.equal((await admin("/admin/",{token:null,auth})).status,403);
    assert.equal((await admin("/api/admin/players",{token:null,auth})).status,403);
    assert.equal((await admin("/admin/admin.js",{target:"https://other.test"})).status,403);
    for (const bad of [await sign({exp:1}),await sign({aud:["wrong"]}),await sign({iss:"https://other.test"}),
      await sign({email:"other@example.test"}),await sign({},true)])
      assert.equal((await admin("/admin/",{token:bad})).status,403);
    assert.equal((await admin("/admin/")).status,200);
    assert.equal((await admin("/admin/admin.js")).status,200);
    const mutate = (path,body,opts={}) => admin("/api/admin/"+path,{method:"POST",body,...opts});
    const body = {reason:"Rà soát điểm",requestId:crypto.randomUUID()};
    assert.equal((await mutate("scores/"+score+"/hide",body,{origin:"https://other.test"})).status,403);
    const outputs = await Promise.all([mutate("scores/"+score+"/hide",body),mutate("scores/"+score+"/hide",body)]);
    assert.deepEqual(outputs.map(r=>r.status),[200,200]);
    assert.equal((await profile(db,auth)).stats.runs,0);
    assert.equal((await (await admin("/api/admin/audit-logs")).json()).rows.length,1);
    assert.equal((await mutate("scores/"+score+"/restore",body)).status,409);
    assert.equal((await profile(db,auth)).stats.runs,0);
    assert.equal((await mutate("scores/"+score+"/restore",{...body,requestId:crypto.randomUUID()})).status,200);
    assert.equal((await profile(db,auth)).stats.runs,1);
    const playerAction = (action,change={}) => mutate("players/"+owner.id+"/"+action,
      {reason:"Điều chỉnh hồ sơ",requestId:crypto.randomUUID(),...change});
    assert.equal((await playerAction("rename",{name:"Chim Đổi Tên"})).status,200);
    assert.equal((await playerAction("ban")).status,200);
    assert.equal((await get(db,"profile/me",auth)).status,403);
    const list = await (await admin("/api/admin/players?sort=best&filter=banned&q="+owner.publicCode)).json();
    assert.equal(list.rows[0].name,"Chim Đổi Tên");
    assert.equal(list.rows[0].best,25);
    assert.equal((await playerAction("unban")).status,200);
    assert.equal((await profile(db,auth)).name,"Chim Đổi Tên");
    assert.equal((await (await admin("/api/admin/overview")).json()).metrics.total,25);
    assert.equal((await (await admin("/api/admin/scores?status=hidden")).json()).rows.length,0);
    assert.equal((await (await admin("/api/admin/rejected-sessions")).json()).rows.length,0);
    assert.equal((await admin("/api/admin/players?page=501")).status,400);
  } finally { globalThis.fetch = realFetch; }
});
