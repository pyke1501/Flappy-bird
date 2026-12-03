import test from "node:test";
import assert from "node:assert/strict";
import {worker,Flight,periodStart,database} from "./local-runtime.mjs";
const DB=database();
async function call(path, method="GET", body, cookie="", db=DB, ip="test") {
  return worker.fetch(new Request("https://test.invalid/api/"+path,{method,
    headers:{Cookie:cookie,"Content-Type":"application/json","CF-Connecting-IP":ip},
    body:body===undefined?undefined:JSON.stringify(body)}),{DB:db});
}
async function player(name) {
  const r=await call("players","POST",{name});
  assert.equal(r.status,201);
  assert.match(r.headers.get("Set-Cookie"),/HttpOnly/);
  return r.headers.get("Set-Cookie").split(";")[0];
}
async function start(cookie) {
  const r=await call("game/start","POST",{},cookie);
  assert.equal(r.status,201);
  const run=await r.json();
  DB.sql.prepare("UPDATE game_sessions SET started_at=started_at-90000 WHERE id=?").run(run.session);
  return run;
}
function replay(seed,target) {
  const run=Flight.create(seed), flaps=[];
  while (!run.crash && run.ticks<4000) {
    const next=run.pipes.find(pipe=>pipe.x+52>56);
    const aim=next ? next.topHeight+64 : 185;
    if(run.score<target && run.y>aim && run.vy>0) {run.vy=-4.6;flaps.push(run.ticks);}
    Flight.step(run);
  }
  return {ticks:run.ticks,flaps,score:run.score};
}
test("shared flight simulation and bounded replays",()=>{
  const run=replay(1234,4);
  assert.ok(run.score>=1);
  assert.equal(Flight.verify(1234,run.ticks,run.flaps),run.score);
  assert.equal(Flight.verify(1234,run.ticks+1,run.flaps),null);
  assert.equal(Flight.verify(1,36001,[]),null);
  assert.equal(Flight.verify(1,50,[4,4]),null);
});
test("fixed-step recording survives refresh rates, throttling and a background timestamp gap",()=>{
  const recording=replay(1234,10);
  for(const interval of [1000/60,1000/120,1000/144,1000/30,90]){
    const run=Flight.create(1234);
    let remainder=0,frame=0,next=0;
    while(!run.crash){
      remainder+=Math.min(++frame===120?5000:interval,50)/(1000/60);
      while(remainder>=1 && !run.crash) {
        if(recording.flaps[next]===run.ticks){run.vy=-4.6;next++;}
        remainder--;Flight.step(run);
      }
    }
    assert.equal(run.ticks,recording.ticks);
    assert.equal(run.score,recording.score);
    assert.equal(Flight.verify(1234,run.ticks,recording.flaps),recording.score);
  }
});
test("Ho Chi Minh day and Monday boundaries",()=>{
  const boundary=Date.parse("2026-12-06T17:00:00Z");
  assert.equal(periodStart("weekly",boundary),boundary);
  assert.equal(periodStart("weekly",boundary-1),boundary-7*86400000);
  assert.equal(periodStart("daily",boundary-1),boundary-86400000);
});
test("identity, duplicate names, verification, concurrency and moderation",async()=>{
  const a=await player("Chim Việt"), b=await player("Chim Việt");
  assert.notEqual(a,b);
  assert.equal((await call("players/me","PATCH",{name:"<script>"},a)).status,400);
  assert.equal((await call("players/me","PATCH",{name:"Đại Bàng"},a)).status,200);
  assert.equal((await call("players/me","GET",undefined,"__Host-flappy="+ "0".repeat(64))).status,401);
  const run=await start(a), recording=replay(run.seed,1);
  const body={session:run.session,ticks:recording.ticks,flaps:recording.flaps};
  assert.equal((await call("game/finish","POST",body,b)).status,404);
  const results=await Promise.all([call("game/finish","POST",body,a),call("game/finish","POST",body,a)]);
  assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
  assert.equal((await results.find(x=>x.status===200).json()).record,true);
  const board=await (await call("leaderboard","GET",undefined,b)).json();
  assert.equal(board.rows[0].name,"Đại Bàng");
  assert.equal(board.rows[0].mine,0);
  assert.equal(board.rows[0].score,recording.score);
  const again=await start(a), replay2=replay(again.seed,0);
  assert.equal((await call("game/finish","POST",{session:again.session,ticks:replay2.ticks,flaps:[]},a)).status,200);
  assert.equal((await (await call("leaderboard")).json()).rows.length,1);
  const fake=await start(a);
  assert.equal((await call("game/finish","POST",{...body,session:fake.session,score:888},a)).status,422);
  const expired=await start(a);
  DB.sql.prepare("UPDATE game_sessions SET expires_at=0 WHERE id=?").run(expired.session);
  assert.equal((await call("game/finish","POST",{...body,session:expired.session},a)).status,410);
  DB.sql.prepare("UPDATE scores SET verification_status='hidden' WHERE session_id=?").run(run.session);
  assert.equal((await (await call("leaderboard")).json()).rows[0].score,0);
  DB.sql.prepare("UPDATE scores SET verification_status='verified' WHERE session_id=?").run(run.session);
  assert.equal((await call("leaderboard","GET",undefined,"",{})).status,503);
});
test("100 places, consistent ties and own position beyond cutoff",async()=>{
  const cookie=await player("Ngoài top");
  const p=DB.sql.prepare("SELECT id FROM players WHERE display_name=?").get("Ngoài top").id;
  const now=Date.now();
  for(let i=0;i<=105;i++) {
    const id=i===105?p:"seed-"+String(i).padStart(3,"0");
    if(i!==105) DB.sql.prepare("INSERT INTO players VALUES(?,?,?,?,?,0)").run(id,"Đồng tên",id,now,now);
    DB.sql.prepare("INSERT INTO game_sessions(id,player_id,seed,game_version,started_at,expires_at) VALUES(?,?,1,'test',?,?)").run(id,id,now-1000,now+60000);
    DB.sql.prepare("INSERT INTO scores(session_id,player_id,score,duration_ms,achieved_at) VALUES(?,?,?,?,?)").run(id,id,200,1000,now+i);
  }
  const top=await (await call("leaderboard")).json();
  assert.equal(top.rows.length,100);
  const personal=await (await call("leaderboard/me","GET",undefined,cookie)).json();
  assert.equal(personal.me.rank,106);
});
test("creation budget and request limit",async()=>{
  let response;
  for(let i=0;i<9;i++) response=await call("players","POST",{name:"Bird"},"",DB,"separate");
  assert.equal(response.status,429);
  assert.equal((await call("players","POST",{name:"x".repeat(41000)})).status,413);
});

test("online physics bounds and full clearance",()=>{
  const run=Flight.create(7);
  run.ticks=1;
  run.pipes=[{x:7,topHeight:120,passed:false}];
  Flight.step(run);
  assert.equal(run.score,0);
  Flight.step(run);
  assert.equal(run.score,1);
  Flight.step(run);
  assert.equal(run.score,1);
  run.pipes=[{x:68,topHeight:220,passed:false}];
  Flight.step(run);
  assert.equal(run.crash,"pipe");
  const ceiling=Flight.create(1,10);
  Flight.step(ceiling);
  assert.equal(ceiling.y,10);
  assert.equal(ceiling.vy,0);
});

test("period rotation, bans, rename and authenticated API errors",async()=>{
  const db=database();
  const r=await call("players","POST",{name:"Hải Âu"},"",db);
  const cookie=r.headers.get("set-cookie").split(";")[0];
  const id=db.sql.prepare("SELECT id FROM players").get().id;
  const now=Date.now();
  for(const [session,score,time] of [["old",101,periodStart("weekly",now)-1],["current",63,now]]) {
    db.sql.prepare("INSERT INTO game_sessions(id,player_id,seed,game_version,started_at,expires_at) VALUES(?,?,1,'test',?,?)").run(session,id,time-1000,time);
    db.sql.prepare("INSERT INTO scores(session_id,player_id,score,duration_ms,achieved_at) VALUES(?,?,?,?,?)").run(session,id,score,1000,time);
  }
  for(const [period,score] of [["daily",63],["weekly",63],["all",101]]) {
    const {rows}=await (await call("leaderboard?period="+period,"GET",undefined,cookie,db)).json();
    assert.equal(rows[0].score,score);
  }
  assert.equal((await call("players/me","PATCH",{name:"Chim Ưng"},cookie,db)).status,200);
  assert.equal((await (await call("leaderboard","GET",undefined,"",db)).json()).rows[0].name,"Chim Ưng");
  db.sql.prepare("UPDATE players SET is_banned=1 WHERE id=?").run(id);
  assert.equal((await call("game/start","POST",{},cookie,db)).status,403);
  assert.equal((await (await call("leaderboard","GET",undefined,"",db)).json()).rows.length,0);
  db.sql.prepare("UPDATE players SET is_banned=0 WHERE id=?").run(id);
  assert.equal((await call("leaderboard?period=invalid","GET",undefined,cookie,db)).status,400);
  const {session,seed}=await (await call("game/start","POST",{},cookie,db)).json();
  const run=replay(seed,0);
  assert.equal((await call("game/finish","POST",{session,ticks:run.ticks,flaps:[]},cookie,db)).status,422);
  assert.ok(db.sql.prepare("SELECT rejection_reason FROM game_sessions WHERE id=?").get(session).rejection_reason);
});
