import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {database,worker,Flight} from "./local-runtime.mjs";

const migration=n=>readFileSync("migrations/"+n,"utf8");
function player(db,id="bird") {
  db.sql.prepare("INSERT INTO players VALUES(?,?,?,?,?,0)").run(id,id,crypto.randomUUID(),1,1);
}
function score(db,points,id="bird",at=Date.now()) {
  const session=crypto.randomUUID();
  db.sql.prepare("INSERT INTO game_sessions(id,player_id,seed,game_version,started_at,expires_at) VALUES(?,?,1,'fixture',?,?)").run(session,id,at-1000,at+1000);
  db.sql.prepare("INSERT INTO scores VALUES(?,?,?,?,?,'verified')").run(session,id,points,1000,at);
  return session;
}
function reconcile(db) {
  assert.deepEqual(db.sql.prepare(readFileSync("scripts/economy-audit.sql","utf8")).all(),[]);
  const rows=db.sql.prepare(`SELECT w.*,COALESCE(SUM(t.coins),0) AS coins,COALESCE(SUM(t.xp),0) AS xp FROM economy_wallet w
    LEFT JOIN economy_transactions t USING(player_id) GROUP BY w.player_id`).all();
  for(const r of rows){assert.equal(r.balance,r.coins);assert.equal(r.total_xp,r.xp);assert.equal(r.balance,r.earned-r.revoked);}
}
test("official reward examples, score claims and level thresholds",()=>{
  for(const [points,coins,xp,level] of [[0,0,0,1],[1,21,7,1],[10,60,25,1],[25,150,55,1],[50,345,105,2]]) {
    const db=database();player(db);score(db,points);
    const row=db.sql.prepare("SELECT * FROM economy_wallet").get();
    assert.deepEqual([row.balance,row.total_xp,row.level],[coins,xp,level]);reconcile(db);
    if(points) {
      score(db,points);
      assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM economy_transactions WHERE kind='PERSONAL_BEST_REWARD'").get().n,1);
    }
  }
  const db=database();player(db);
  for(const level of [2,3,5,10,12,20,30,50,75,100,101,1000000]) {
    const threshold=25*(level-1)*(level+2);
    for(const delta of [-1,0,1]) {
      db.sql.prepare("UPDATE player_wallets SET total_xp=?").run(threshold+delta);
      assert.equal(db.sql.prepare("SELECT level FROM economy_wallet").get().level,level-(delta<0?1:0));
    }
  }
  for(const xp of [-1,Number.MAX_SAFE_INTEGER+1]) assert.throws(()=>db.sql.prepare("UPDATE player_wallets SET total_xp=?").run(xp));
});
test("legacy snapshot includes banned, excludes hidden, survives cutover and caps both assets",()=>{
  const db=database(false);
  db.sql.exec(migration("0003_foundation.sql"));db.sql.exec(migration("0004_admin_auth.sql"));
  player(db);player(db,"banned");
  score(db,800);score(db,700);score(db,10000,"banned");
  const hidden=score(db,9000);
  db.sql.prepare("UPDATE scores SET verification_status='hidden' WHERE session_id=?").run(hidden);
  db.sql.exec("UPDATE players SET is_banned=1 WHERE id='banned'");
  db.sql.exec(migration("0005_economy.sql"));
  const rows=db.sql.prepare("SELECT balance,total_xp,highest_level FROM player_wallets ORDER BY balance").all();
  assert.deepEqual(rows.map(Object.values),[[1500,3000,10],[5000,10000,19]]);
  score(db,50);
  assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM economy_transactions WHERE kind='SCORE_MILESTONE'").get().n,0);
  assert.throws(()=>score(db,1,"banned"));
  reconcile(db);
});
test("daily cap follows Vietnam midnight while XP, milestones and record reward stay independent",()=>{
  const db=database();player(db);
  db.sql.exec("UPDATE economy_rules SET daily_base_coin_cap=8");
  const midnight=Date.parse("2026-12-03T17:00:00Z");
  score(db,10,"bird",midnight-2);score(db,25,"bird",midnight-1);score(db,5,"bird",midnight);
  assert.deepEqual(db.sql.prepare("SELECT coins,xp FROM economy_transactions WHERE kind='GAME_REWARD' ORDER BY created_at").all().map(Object.values),[[8,25],[0,55],[5,15]]);
  reconcile(db);
});
test("source adjustments alternate, stale operations and partial SQL failures roll back",()=>{
  const db=database();player(db);const first=score(db,50);
  const wallet=()=>db.sql.prepare("SELECT * FROM economy_wallet").get();
  function adjust(session,action,revision=wallet().revision){
    const w=wallet();
    db.sql.prepare("INSERT INTO economy_operations VALUES(?,?,?,?,?,?,?,?,?)").run(crypto.randomUUID(),session,action,"test operator","fixture reason",revision,w.balance,w.total_xp,Date.now());
  }
  const original=wallet();
  for(let i=0;i<2;i++){
    adjust(first,"revoke");assert.equal(wallet().balance,0);assert.equal(wallet().total_xp,0);
    assert.throws(()=>adjust(first,"revoke"));assert.throws(()=>adjust(first,"restore",original.revision));
    adjust(first,"restore");assert.equal(wallet().balance,345);assert.equal(wallet().highest_level,2);reconcile(db);
  }
  score(db,1);assert.throws(()=>adjust(first,"revoke"));
  const before=wallet();
  db.sql.exec("CREATE TRIGGER fixture_fail BEFORE INSERT ON economy_transactions WHEN NEW.kind='PERSONAL_BEST_REWARD' BEGIN SELECT RAISE(ABORT,'fixture error'); END");
  assert.throws(()=>score(db,55));assert.deepEqual(wallet(),before);
  assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM scores").get().n,2);
  assert.throws(()=>db.sql.exec("UPDATE economy_transactions SET coins=100"));assert.throws(()=>db.sql.exec("DELETE FROM economy_transactions"));
  reconcile(db);
});
test("economy routes enforce player and admin gates",async()=>{
  const db=database();
  for(const path of ["economy/me","economy/transactions","economy/settlements/test","admin/economy/overview","admin/economy/revoke"]){
    const r=await worker.fetch(new Request("https://fixture.test/api/"+path),{DB:db});
    assert.equal(r.status,path.startsWith("admin/")?403:401);assert.equal(r.headers.get("Cache-Control"),"no-store");
  }
});
test("multiple earned levels, level milestone, rollback Worker and reward claims",()=>{
  const db=database();player(db);
  const session=score(db,5223);
  const w=db.sql.prepare("SELECT * FROM economy_wallet").get();
  assert.equal(w.level,20);
  const levels=db.sql.prepare("SELECT threshold,coins FROM economy_transactions WHERE kind='LEVEL_UP_REWARD' ORDER BY threshold").all();
  assert.equal(levels.length,19);assert.equal(levels[18].coins,200);
  assert.deepEqual(db.sql.prepare("SELECT threshold,coins FROM economy_transactions WHERE kind='LEVEL_MILESTONE' ORDER BY threshold").all().map(Object.values),[[10,100],[20,250]]);
  db.sql.prepare("UPDATE scores SET verification_status='hidden' WHERE session_id=?").run(session);
  db.sql.prepare("UPDATE scores SET verification_status='verified' WHERE session_id=?").run(session);
  assert.equal(db.sql.prepare("SELECT balance FROM player_wallets").get().balance,w.balance);
  const query=db.sql.prepare("EXPLAIN QUERY PLAN SELECT * FROM economy_transactions WHERE player_id=? ORDER BY created_at DESC,id DESC LIMIT 20").all("bird");
  assert.ok(query.some(r=>r.detail.includes("economy_tx_owner")));
  reconcile(db);
});
test("two initial 25-point settlements share first record, milestones and one level reward",()=>{
  const db=database();player(db);
  for(let i=0;i<2;i++)score(db,25,"bird",1000);
  const w=db.sql.prepare("SELECT balance,total_xp,level FROM economy_wallet").get();
  assert.deepEqual(Object.values(w),[195,110,2]);
  assert.deepEqual(db.sql.prepare("SELECT kind,COUNT(*) FROM economy_transactions GROUP BY kind ORDER BY kind").all().map(Object.values),
    [["GAME_REWARD",2],["LEVEL_UP_REWARD",1],["PERSONAL_BEST_REWARD",1],["SCORE_MILESTONE",2]]);
  reconcile(db);
});
test("ban and score commits preserve the serial winner; unban gives no backpay",()=>{
  for(const banFirst of [false,true]) {
    const db=database();player(db);
    if(!banFirst)score(db,10);
    db.sql.exec("UPDATE players SET is_banned=1");
    assert.throws(()=>score(db,10));
    db.sql.exec("UPDATE players SET is_banned=0");
    assert.equal(db.sql.prepare("SELECT balance FROM player_wallets").get().balance,banFirst?0:60);
    reconcile(db);
  }
});
test("measure prepared statements per authenticated finish including the response",async t=>{
  const db=database(),counts=[];
  let prepared=0,cookie="";
  const DB={...db,prepare(sql){prepared++;return db.prepare(sql);}};
  const post=(path,body)=>worker.fetch(new Request("https://fixture.test/api/"+path,{method:"POST",
    headers:{Cookie:cookie,Origin:"https://fixture.test","Content-Type":"application/json"},body:JSON.stringify(body)}),{DB});
  cookie=(await post("players",{name:"Chim thử"})).headers.get("set-cookie").split(";")[0];
  for(const goal of [0,1,1]){
    const {session}=await (await post("game/start",{})).json();
    db.sql.prepare("UPDATE game_sessions SET seed=1234,started_at=started_at-90000 WHERE id=?").run(session);
    const sim=Flight.create(1234), flaps=[];
    while(!sim.crash){
      const next=sim.pipes.find(p=>p.x+52>56);
      if(sim.score<goal && sim.y>(next?next.topHeight+64:185) && sim.vy>0){flaps.push(sim.ticks);sim.vy=-4.6;}
      Flight.step(sim);
    }
    prepared=0;
    const result=await post("game/finish",{session,ticks:sim.ticks,flaps});
    assert.equal(result.status,200);assert.equal((await result.json()).score,goal);
    counts.push(prepared);
  }
  reconcile(db);
  t.diagnostic("Worker prepared statements (0, first 1, repeated 1) = "+counts.join(", ")+"; mean "+(counts.reduce((a,b)=>a+b,0)/counts.length).toFixed(1)+", excluding internal triggers.");
});
