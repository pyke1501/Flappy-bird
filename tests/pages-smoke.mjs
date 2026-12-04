import assert from "node:assert/strict";
import {setTimeout as wait} from "node:timers/promises";
import {Flight} from "./local-runtime.mjs";
const base="http://127.0.0.1:"+(process.env.PAGES_SMOKE_PORT || "8792");
assert.match(await (await fetch(base)).text(),/id="onlinePanel"/);
const headers={"Content-Type":"application/json"};
async function post(path,body,expected) {
  const r=await fetch(base+"/api/"+path,{method:"POST",headers,body:JSON.stringify(body)});
  assert.equal(r.status,expected,await r.clone().text());
  return r;
}
const p=await post("players",{name:"Kiểm thử"},201);
headers.Cookie=p.headers.get("set-cookie").split(";")[0];
const session=await (await post("game/start",{},201)).json();
const run=Flight.create(session.seed);
while (!run.crash) Flight.step(run);
await wait(Math.ceil(run.ticks*1000/60));
const result=await (await post("game/finish",{session:session.session,ticks:run.ticks,flaps:[]},200)).json();
assert.equal(result.score,run.score);
for(const period of ["daily","weekly","all"]) {
 const board=await (await fetch(base+"/api/leaderboard?period="+period,{headers})).json();
 assert.ok(board.rows.some(row=>row.mine===1 && row.score===result.score));
}
const profile=await (await fetch(base+"/api/profile/me",{headers})).json();
assert.match(profile.publicCode,/^FB-/);
assert.equal(profile.stats.runs,1);
assert.equal(profile.stats.best,result.score);
assert.equal(profile.economy.balance,0);
assert.equal(profile.economy.level,1);
const reward=await (await fetch(base+"/api/economy/settlements/"+session.session,{headers})).json();
assert.equal(reward.totalCoins,0);
assert.equal(reward.settlementId,session.session);
assert.equal((await fetch(base+"/api/sync/state",{headers})).status,200);
assert.equal((await fetch(base+"/admin/")).status,403);
assert.equal((await fetch(base+"/admin/admin.js")).status,403);
const accountHeaders={...headers,Origin:base};
const accountName="smoke_"+crypto.randomUUID().slice(0,8);
const accountPassword=crypto.randomUUID();
const registered=await fetch(base+"/api/auth/register",{method:"POST",headers:accountHeaders,
  body:JSON.stringify({username:accountName,password:accountPassword})});
assert.equal(registered.status,201);
const registeredData=await registered.json();
assert.equal(registeredData.ownerCode,profile.publicCode);
const loggedIn=await fetch(base+"/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json",Origin:base},
  body:JSON.stringify({username:accountName,password:accountPassword})});
assert.equal(loggedIn.status,200);
assert.equal((await loggedIn.json()).ownerCode,profile.publicCode);
assert.equal((await fetch(base+"/api/profile/me",{headers})).status,401);
const loginCookie=loggedIn.headers.get("set-cookie").split(";")[0];
const recovery=await fetch(base+"/api/auth/recovery/create",{method:"POST",headers:{...accountHeaders,Cookie:loginCookie},body:"{}"});
assert.equal(recovery.status,201);
const {code}=await recovery.json();
const resetBody=JSON.stringify({code,password:crypto.randomUUID()});
const resetHeaders={"Content-Type":"application/json",Origin:base};
const reset=await fetch(base+"/api/auth/recover",{method:"POST",headers:resetHeaders,body:resetBody});
assert.equal(reset.status,200);
assert.equal((await reset.json()).ownerCode,profile.publicCode);
assert.equal((await fetch(base+"/api/auth/recover",{method:"POST",headers:resetHeaders,body:resetBody})).status,401);
assert.equal((await fetch(base+"/api/profile/me",{headers:{Cookie:loginCookie}})).status,401);
console.log("Pages/Miniflare served frontend, verified finish, three D1 boards, profile, sync and fail-closed Admin.");
console.log("Pages/Miniflare guest-to-account upgrade, session rotation, password login and one-time recovery passed.");
