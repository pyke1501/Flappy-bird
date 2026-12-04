import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { database, worker } from "./local-runtime.mjs";

const origin="https://shop-fixture.test";
function fixture() {
  const db=database();
  const now=Date.now();
  let serial=0;
  async function call(path,{method="GET",body,cookie,site=origin}={}) {
    const headers={Origin:site,"CF-Connecting-IP":"shop-fixture"};
    if(cookie) headers.Cookie=cookie;
    if(body!==undefined) headers["Content-Type"]="application/json";
    return worker.fetch(new Request(origin+"/api/"+path,{method,headers,body:JSON.stringify(body)}),{DB:db});
  }
  async function player(coins=0) {
    const name="Shop "+(++serial);
    const response=await call("players",{method:"POST",body:{name}});
    assert.equal(response.status,201);
    const cookie=response.headers.get("set-cookie").split(";")[0];
    const id=db.sql.prepare("SELECT id FROM players WHERE display_name=?").get(name).id;
    if(coins) db.sql.prepare("INSERT INTO economy_transactions(id,player_id,kind,coins,xp,created_at) VALUES(?,?,'LEGACY_GRANT',?,17,?)")
      .run("fixture:"+id,id,coins,now);
    const api=(path,opts)=>call("shop/"+path,{cookie,...opts});
    const post=(path,body)=>api(path,{method:"POST",body});
    return {id,cookie,api,post,quote:async(target,kind="item")=>{
      const result=await post("quote",{target,kind});
      assert.equal(result.status,200);
      const {version,price,items}=await result.json();
      return {target,kind,version,price,items,key:crypto.randomUUID()};
    }};
  }
  return {db,player,call,now};
}

test("catalog has 40 items across 10 complete collections with exact bundle totals",async()=>{
 const {db,player}=fixture(), p=await player();
 const {items,collections,version}=await (await p.api("catalog")).json();
 assert.equal(version,"1.3.0");
 assert.equal(items.length,40);assert.equal(collections.length,10);
 assert.equal(new Set(items.map(i=>i.rarity)).size,6);
 assert.deepEqual(db.sql.prepare(`SELECT c.id FROM cosmetic_collections c JOIN collection_items i
   ON i.collection_id=c.id GROUP BY c.id HAVING COUNT(*)<>4 OR SUM(i.allocated_price)<>c.price`).all(),[]);
});

test("purchase, duplicate request recovery, origin/owner gate and exact wallet accounting",async()=>{
 const {db,player,call}=fixture(), a=await player(2500), b=await player(500);
 assert.equal((await call("shop/me")).status,401);
 const quote=await a.quote("vietnam-pipe");
 assert.equal((await a.api("purchases",{method:"POST",body:quote,site:"https://other.test"})).status,403);
 assert.equal((await a.post("purchases",{...quote,price:1})).status,409);
 assert.equal((await a.post("purchases",{...quote,coins:99999})).status,400);
 const rows=await Promise.all([a.post("purchases",quote),a.post("purchases",quote)]);
 assert.deepEqual(rows.map(r=>r.status),[200,200]);
 const [first,retry]=await Promise.all(rows.map(r=>r.json()));
 assert.equal(first.id,retry.id);
 assert.equal(first.afterBalance,2410);
 assert.equal(first.account.economy.lifetimeEarned,2500);
 assert.equal(first.account.economy.lifetimeSpent,90);
 assert.equal(first.account.economy.totalXp,17);
 assert.equal((await b.api("purchases/"+quote.key)).status,404);
 assert.equal((await a.post("purchases",{...quote,key:crypto.randomUUID()})).status,409);
 assert.equal((await a.api("purchases/"+quote.key)).status,200);
 assert.equal(db.sql.prepare("SELECT COUNT(*) n FROM player_inventory").get().n,1);
 assert.deepEqual(db.sql.prepare(readFileSync("scripts/economy-audit.sql","utf8")).all(),[]);
});

test("partial bundle, stale price, delisting and competing accounts or devices",async()=>{
 const {db,player}=fixture(), a=await player(2500), b=await player(100);
 const lone=await a.quote("vietnam-bird"), stale=await a.quote("vietnam","collection");
 assert.equal((await a.post("purchases",lone)).status,200);
 assert.equal((await a.post("purchases",stale)).status,409);
 const bundle=await a.quote("vietnam","collection");
 assert.equal(bundle.items.length,3);
 assert.equal(bundle.price,1187);
 assert.equal((await a.post("purchases",bundle)).status,200);
 const fund=await b.quote("vietnam-pipe"), second=await b.quote("tropical-pipe");
 const results=await Promise.all([b.post("purchases",fund),b.post("purchases",second)]);
 assert.deepEqual(results.map(r=>r.status),[200,409]);
 const classic=await a.quote("sakura-pipe");
 db.sql.prepare("UPDATE cosmetic_items SET price=price+10 WHERE id=?").run(classic.target);
 assert.equal((await a.post("purchases",classic)).status,409);
 db.sql.prepare("UPDATE cosmetic_items SET active=0 WHERE id=?").run(classic.target);
 assert.equal((await a.post("quote",{target:classic.target,kind:"item"})).status,409);
 assert.equal(db.sql.prepare("SELECT COUNT(*) n FROM player_inventory WHERE player_id=?").get(a.id).n,4);
});

test("server owns equipment, revision prevents stale writes and SQL errors roll everything back",async()=>{
 const {db,player}=fixture(), a=await player(2500);
 const offer=await a.quote("vietnam","collection");
 db.sql.exec("CREATE TRIGGER fixture_reject BEFORE INSERT ON economy_transactions WHEN NEW.kind='COLLECTION_PURCHASE' BEGIN SELECT RAISE(ABORT,'fixture failure'); END;");
 assert.equal((await a.post("purchases",offer)).status,503);
 for(const table of ["shop_purchases","shop_purchase_items","player_inventory"])
   assert.equal(db.sql.prepare("SELECT COUNT(*) n FROM "+table).get().n,0);
 assert.equal(db.sql.prepare("SELECT balance FROM player_wallets").get().balance,2500);
 const equip=body=>a.api("equipment",{method:"PUT",body});
 assert.equal((await equip({slots:{bird:"vietnam-bird"},revision:0})).status,409);
 db.sql.exec("DROP TRIGGER fixture_reject");
 assert.equal((await a.post("purchases",offer)).status,200);
 assert.equal((await equip({slots:{bird:"vietnam-pipe"},revision:0})).status,409);
 const first=await equip({slots:{bird:"vietnam-bird"},revision:0});
 assert.equal(first.status,200);
 assert.equal((await first.json()).revision,1);
 assert.equal((await equip({slots:{},revision:0})).status,409);
 const removed=await equip({slots:{},revision:1});
 assert.deepEqual((await removed.json()).equipment,{});
});

test("purchase spending blocks a reversal that would overdraw and preserves inventory",async()=>{
 const {db,player,now}=fixture(), a=await player();
 db.sql.prepare("INSERT INTO game_sessions(id,player_id,seed,game_version,started_at,expires_at) VALUES('fixture-run',?,1,'test',?,?)").run(a.id,now-1000,now+1000);
 db.sql.prepare("INSERT INTO scores(session_id,player_id,score,duration_ms,achieved_at) VALUES('fixture-run',?,35,500,?)").run(a.id,now);
 const quote=await a.quote("vietnam-pipe");
 assert.equal((await a.post("purchases",quote)).status,200);
 assert.throws(()=>db.sql.prepare(`INSERT INTO economy_operations SELECT 'fixture-operation','fixture-run','revoke','fixture',
   'fixture',revision,balance,total_xp,? FROM player_wallets WHERE player_id=?`).run(now,a.id),/insufficient balance/);
 assert.equal(db.sql.prepare("SELECT COUNT(*) n FROM player_inventory").get().n,1);
 assert.equal(db.sql.prepare("SELECT reversed FROM economy_settlements").get().reversed,0);
});
