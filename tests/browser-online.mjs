import assert from "node:assert/strict";
import {generateVerifier} from "../scripts/admin-password.mjs";
import {spawn} from "node:child_process";
import {mkdir,mkdtemp,readFile,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {database,serve} from "./local-runtime.mjs";
import {checkProfileText,profileContrast,profileScreenshots} from "./profile-contrast.mjs";
const profilePreview = process.env.TEST_PROFILE_PREVIEW === "1";
const economyPreview=process.env.TEST_ECONOMY_PREVIEW==="1";
const external = economyPreview || profilePreview || process.env.TEST_FOUNDATION_PREVIEW === "1";
const admin = external ? {} : {ADMIN_AUTH_MODE:"access",ADMIN_HOST:"flappy-admin.test",ACCESS_ISSUER:"https://browser-test.cloudflareaccess.com",
  ACCESS_AUD:"browser-local",ADMIN_EMAILS:"test-admin@example.test"};
const {server,DB}=serve(admin);
await new Promise(done=>server.listen(0,"127.0.0.1",done));
const localOrigin="http://localhost:"+server.address().port;
const origin=external ? "https://leaderboard-preview.flappy-bird-bfw.pages.dev" : localOrigin;
const cleanup=[];
async function waitFor(fn) {
  for(let i=0;i<120;i++){const value=await fn(); if(value)return value; await delay(100);}
  throw Error("Timed out waiting for "+fn);
}
async function browser(mobile) {
  const profile=await mkdtemp(path.join(tmpdir(),"flappy-online-test-"));
  const child=spawn(process.env.CHROME_BIN || "C:/Program Files/Google/Chrome/Application/chrome.exe",
    ["--headless","--disable-gpu","--disable-extensions","--no-first-run","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],
    {windowsHide:true,stdio:"ignore"});
  cleanup.push(()=>child.kill());
  const port=await waitFor(async()=>{try{return (await readFile(path.join(profile,"DevToolsActivePort"),"utf8")).split(/\s/)[0];} catch{return null;}});
  const pages=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();
  const socket=new WebSocket(pages.find(page=>page.type==="page").webSocketDebuggerUrl);
  cleanup.push(()=>socket.close());
  await new Promise(done=>socket.addEventListener("open",done,{once:true}));
  const pending=new Map();let counter=0;
  let fixtureCookie;
  socket.onmessage=({data})=>{
    const msg=JSON.parse(data);
    if(pending.has(msg.id)){pending.get(msg.id)(msg);pending.delete(msg.id);}
    if (profilePreview && msg.method==="Fetch.requestPaused") void fixtureResponse(msg.params);
  };
  async function fixtureResponse({requestId,request}) {
    const url = new URL(request.url);
    const headers = {"Content-Type":"application/json","Origin":localOrigin};
    if (fixtureCookie) headers.Cookie = fixtureCookie;
    try {
      const response = await fetch(localOrigin+url.pathname+url.search,{
        headers,method:request.method,body:request.postData
      });
      const cookie = response.headers.get("set-cookie");
      if (cookie) fixtureCookie = cookie.split(";")[0];
      await send("Fetch.fulfillRequest",{requestId,responseCode:response.status,
        responseHeaders:[{name:"Content-Type",value:"application/json"}],
        body:Buffer.from(await response.arrayBuffer()).toString("base64")});
    } catch {
      await send("Fetch.failRequest",{requestId,errorReason:"Failed"});
    }
  }
  async function send(method,params={}) {
    const id=++counter;
    const result=new Promise(done=>pending.set(id,done));
    socket.send(JSON.stringify({id,method,params}));
    const reply=await result;
    if(reply.error)throw Error(reply.error.message);
    return reply.result;
  }
  async function evaluate(expression) {
    const r=await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true,userGesture:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description || expression);
    return r.result.value;
  }
  if (profilePreview) await send("Fetch.enable",{patterns:[{urlPattern:origin+"/api/*"}]});
  if(mobile) await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:2,mobile:true});
  if(!mobile) {
    await send("Page.navigate",{url:origin+"/style.css"});
    await waitFor(()=>evaluate("location.pathname==='/style.css' && document.readyState==='complete'"));
    if(!economyPreview)await evaluate(`localStorage.setItem("flappy_bird_best_score_v1","61");localStorage.setItem("flappy_bird_color_v1","eagle");localStorage.setItem("flappy_bird_player_name_v1","Chim Việt");localStorage.setItem("flappy_bird_leaderboard_v1",JSON.stringify([{name:"Cũ",score:61,color:"eagle",date:1}]));`);
  }
  await send("Page.navigate",{url:origin});
  await waitFor(()=>evaluate("typeof Online !== 'undefined' && document.readyState==='complete'"));
  return {evaluate,send};
}
function seedExtraScore() {
  const player = DB.sql.prepare("SELECT id FROM players WHERE display_name='Chim Việt' LIMIT 1").get();
  const now = Date.now()-86400000;
  const session = crypto.randomUUID();
  DB.sql.prepare("INSERT INTO game_sessions(id,player_id,seed,game_version,started_at,expires_at) VALUES(?,?,1,'test',?,?)")
    .run(session,player.id,now-30000,now);
  DB.sql.prepare("INSERT INTO scores(session_id,player_id,score,duration_ms,achieved_at) VALUES(?,?,12,30000,?)")
    .run(session,player.id,now);
}
async function capture(client,name) {
  if(!process.env.ECONOMY_SCREENSHOTS)return;
  const folder="artifacts/economy-v12";
  await mkdir(folder,{recursive:true});
  const {data}=await client.send("Page.captureScreenshot",{format:"png"});
  await writeFile(path.join(folder,name+".png"),Buffer.from(data,"base64"));
}
async function legacyLevelFixture(client) {
  const fixture=database(false), raw=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex");
  const digest=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))).toString("hex");
  fixture.sql.prepare("INSERT INTO players VALUES('legacy','Chim Tri Ân',?,?,?,0)").run(digest,Date.now(),Date.now());
  fixture.sql.exec("INSERT INTO game_sessions(id,player_id,seed,game_version,started_at,expires_at) VALUES('old','legacy',1,'fixture',1,100)");
  fixture.sql.exec("INSERT INTO scores VALUES('old','legacy',49,100,2,'verified')");
  for(const file of ["0003_foundation.sql","0004_admin_auth.sql","0005_economy.sql"])fixture.sql.exec(await readFile("migrations/"+file,"utf8"));
  admin.DB=fixture;
  await client.send("Network.setCookie",{url:origin,name:"__Host-flappy",value:raw,path:"/",secure:true,httpOnly:true});
  await client.send("Page.navigate",{url:origin});
  await waitFor(()=>client.evaluate("Boolean(document.querySelector('#economyGift')) && !economyGift.hidden"));
  assert.ok(await client.evaluate("legacyNotice.textContent.includes('49 xu') && legacyNotice.textContent.includes('98 XP')"));
  await capture(client,"local-legacy");await client.evaluate("dismissGift.click()");
  const ticket=await client.evaluate("Online.api('game/start','POST',{})");
  fixture.sql.prepare("UPDATE game_sessions SET seed=1234,started_at=started_at-90000 WHERE id=?").run(ticket.session);
  await client.evaluate(`(async()=>{
    const sim=Flight.create(1234), flaps=[];
    while(!sim.crash && sim.ticks<3000){
      const pipe=sim.pipes.find(p=>p.x+52>56);
      if(sim.score<1 && sim.y>(pipe?pipe.topHeight+64:185) && sim.vy>0){flaps.push(sim.ticks);sim.vy=-4.6;}
      Flight.step(sim);
    }
    await Online.finish(${JSON.stringify(ticket)},sim.ticks,flaps);
  })()`);
  await waitFor(()=>client.evaluate("rewardHeading.textContent.includes('LEVEL UP! LV 2')"));
  await client.evaluate("runReward.open=true");
  await capture(client,"local-level-up");
  assert.ok(await client.evaluate("rewardLines.textContent.includes('Tăng cấp')"));
  assert.ok(await client.evaluate(`(()=>{const old=Economy.finish({});Economy.start();old.confirmed({totalCoins:999,xp:999,entries:[]});return runReward.hidden})()`));
  await client.send("Page.navigate",{url:origin});
  await waitFor(()=>client.evaluate("economyHud.textContent.includes('LV 2') && !economyHud.textContent.includes('Đã lưu')"));
  assert.equal(await client.evaluate("economyGift.hidden"),true);
  console.log("Legacy snapshot, one-time notice, verified level-up and stale run response checks passed.");
}
async function previewEconomy(a,b) {
  await a.send("Emulation.setDeviceMetricsOverride",{width:1366,height:768,deviceScaleFactor:1,mobile:false});
  for(const c of [a,b]){
    await waitFor(()=>c.evaluate("economyHud.textContent.includes('LV 1')"));
    const w=await c.evaluate("Online.api('economy/me')");
    assert.deepEqual([w.balance,w.totalXp,w.level],[0,0,1]);
  }
  await capture(a,"preview-desktop");await capture(b,"preview-mobile");
  // Both isolated browser profiles are created by this test. Recovery codes stay in memory.
  const code=await a.evaluate("Online.api('auth/recovery/create','POST',{}).then(r=>r.code)");
  assert.ok(typeof code==="string");
  await b.evaluate("Online.api('auth/recovery/restore','POST',{confirm:true,code:"+JSON.stringify(code)+"}).then(()=>true)");
  await b.send("Page.navigate",{url:origin});
  await waitFor(()=>b.evaluate("typeof Online!=='undefined' && economyHud.textContent.includes('LV 1')"));
  const run=async c=>{
    const replay=await c.evaluate(`(async()=>{
      const ticket=await Online.api('game/start','POST',{});
      const game=Flight.create(ticket.seed),flaps=[];
      while(!game.crash && game.ticks<2000){
        const pipe=game.pipes.find(p=>p.x+52>56);
        if(game.score<1 && game.y>(pipe ? pipe.topHeight+64 : 185) && game.vy>0){flaps.push(game.ticks);game.vy=-4.6;}
        Flight.step(game);
      }
      return {session:ticket.session,ticks:game.ticks,flaps};
    })()`);
    await delay(Math.ceil(replay.ticks*1000/60)+200);
    const result=await c.evaluate("Online.api('game/finish','POST',"+JSON.stringify(replay)+")");
    assert.ok(result.verified);
    const retry=await c.evaluate("Online.api('game/finish','POST',"+JSON.stringify(replay)+").catch(e=>e.status)");
    assert.equal(retry,409);
    return result;
  };
  const runs=await Promise.all([run(a),run(b)]);
  assert.ok(runs.some(r=>r.score>0));
  const wallets=await Promise.all([a,b].map(c=>c.evaluate("Online.api('economy/me')")));
  assert.deepEqual(wallets[0],wallets[1]);
  assert.equal(wallets[0].balance,runs.reduce((s,r)=>s+r.rewards.totalCoins,0));
  assert.equal(wallets[0].totalXp,runs.reduce((s,r)=>s+r.rewards.xp,0));
  await b.evaluate("economyHud.click()");
  await waitFor(()=>b.evaluate("Boolean(walletHistory.children.length)"));
  await capture(b,"preview-wallet");
  await b.evaluate("profileTabs.querySelector('[data-tab=level]').click()");
  await waitFor(()=>b.evaluate("levelRules.textContent.includes('Bất tử')"));
  await capture(b,"preview-level");
  await b.evaluate("profileClose.click();leaderboardBtn.click()");
  await waitFor(()=>b.evaluate("onlineStatus.textContent.includes('LV ')"));
  await a.evaluate("Online.api('auth/recovery/revoke','POST',{}).then(()=>true)");
  console.log("Preview HTTPS: two browser profiles, new wallet, recovery, concurrent verified finishes, idempotent retries, shared assets, ledger, level and board passed.");
}

async function foundationFlow(a,b) {
  for (const client of [a,b]) await waitFor(()=>client.evaluate("Boolean(localStorage.getItem('flappy_v11_owner'))"));
  const tab = (client,name) => client.evaluate("profileTabs.querySelector('[data-tab="+name+"]').click()");
  await a.evaluate("profileBtn.click()");
  const playerCode = await waitFor(()=>a.evaluate("profileCode.textContent.startsWith('FB-') && profileCode.textContent"));
  assert.equal(await a.evaluate("profileAvatar.querySelectorAll('canvas').length"),1);
  await tab(a,"sync");
  await waitFor(()=>a.evaluate("!profileImport.hidden"));
  await a.evaluate("profileImport.click()");
  await waitFor(()=>a.evaluate("profileConnection.textContent==='Đã đồng bộ' && profileImport.hidden"));
  await tab(a,"stats");
  await waitFor(()=>a.evaluate("profileChart.querySelectorAll('.profile-bars span').length===21"));
  await a.evaluate("profileDays.value='30';profileDays.dispatchEvent(new Event('change'))");
  await waitFor(()=>a.evaluate("profileChart.querySelectorAll('.profile-bars span').length===90"));
  await tab(a,"security");
  await waitFor(()=>a.evaluate("!recoveryCreate.disabled"));
  await a.evaluate("recoveryCreate.click()");
  const recovery = await waitFor(()=>a.evaluate("recoverySecret.textContent"));
  await checkProfileText(a,"recovery secret","#recoveryOnce p,#recoverySecret,#recoveryOnce button");
  assert.equal(await a.evaluate("Object.values(localStorage).every(value=>!value.includes('FB-RK-'))"),true);
  await a.evaluate("recoverySaved.click();profileClose.click();profileBtn.click()");
  await tab(a,"security");
  assert.equal(await a.evaluate("recoverySecret.textContent"),"");
  await b.evaluate("profileBtn.click()");
  const firstCodeB = await waitFor(()=>b.evaluate("profileCode.textContent.startsWith('FB-') && profileCode.textContent"));
  assert.notEqual(firstCodeB,playerCode);
  await tab(b,"stats");
  await waitFor(()=>b.evaluate("profileHistory.textContent.includes('Chưa có lượt')"));
  await checkProfileText(b,"empty history","#profileHistory li,#historyPrev,#historyNext");
  await tab(b,"security");
  await waitFor(()=>b.evaluate("recoveryState.textContent==='Chưa thiết lập'"));
  await checkProfileText(b,"unconfigured recovery","#recoveryState,#recoveryRevoke");
  await waitFor(()=>b.evaluate("!recoveryCreate.disabled"));
  await b.evaluate("recoveryCreate.click()");
  const recoveryB = await waitFor(()=>b.evaluate("recoverySecret.textContent"));
  await b.evaluate("recoverySaved.click()");
  await b.evaluate("restoreCode.value="+JSON.stringify(recovery)+";restoreForm.requestSubmit()");
  await waitFor(()=>b.evaluate("profileStatus.textContent.includes('Xác nhận')"));
  await checkProfileText(b,"confirmation warning","#profileStatus,.profile-checkbox");
  await b.evaluate("restoreCode.value="+JSON.stringify(recovery)+";restoreConfirm.checked=true;restoreForm.requestSubmit()");
  await waitFor(()=>b.evaluate("profileStatus.textContent.includes('Đã khôi phục') && profileCode.textContent==="+JSON.stringify(playerCode)));
  assert.equal(await b.evaluate("document.documentElement.scrollWidth<=innerWidth && profileDialog.scrollWidth<=profileDialog.clientWidth"),true);
  assert.equal(await b.evaluate("profileLocal.innerText.includes('30 / 30')"),true);
  await checkProfileText(b,"recovery success","#profileStatus");
  if (!external || profilePreview) {
    const history = await b.evaluate("Online.api('profile/history').then(r=>r.rows.length)");
    assert.ok(history>=2);
    assert.equal(await b.evaluate("Online.api('auth/devices').then(r=>r.rows.length)"),2);
  }
  await profileContrast(b,waitFor);
  const stats = client=>client.evaluate("Online.api('profile/me').then(p=>({id:p.id,stats:p.stats,ranks:p.ranks}))");
  assert.deepEqual(await stats(b),await stats(a));
  await b.evaluate("profileName.value='Chim Đa Thiết Bị';profileRenameForm.requestSubmit()");
  await waitFor(()=>b.evaluate("profileStatus.textContent.includes('Đã đổi biệt danh')"));
  assert.equal(await a.evaluate("Online.api('players/me').then(p=>p.name)"),"Chim Đa Thiết Bị");
  await a.evaluate("profileClose.click()");
  await a.send("Network.enable");
  await a.send("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await a.evaluate("document.querySelector('[data-color=blue]').click()");
  await a.send("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await waitFor(()=>b.evaluate("Online.api('sync/state').then(s=>s.equipment.bird==='blue')"));
  await tab(b,"security");
  await waitFor(()=>b.evaluate("!revokeOthers.disabled"));
  await b.evaluate("revokeOthers.click()");
  await waitFor(()=>b.evaluate("profileStatus.textContent.includes('Đã đăng xuất các thiết bị khác')"));
  assert.equal(await a.evaluate("Online.api('players/me').catch(e=>e.status)"),401);
  assert.equal(await b.evaluate("fetch('/admin/').then(r=>r.status)"),403);
  await b.evaluate("restoreCode.value="+JSON.stringify(recoveryB)+";restoreConfirm.checked=true;restoreForm.requestSubmit()");
  await waitFor(()=>b.evaluate("profileCode.textContent==="+JSON.stringify(firstCodeB)));
  assert.equal(await b.evaluate("Online.api('sync/state').then(s=>s.progress)"),0);
  assert.equal(await b.evaluate("profileLocal.innerText.includes('30 / 30')"),false);
  console.log("Profile, legacy import, statistics, recovery, validation, responsive layout, offline sync and device revocation passed.");
}

async function adminBrowserFlow(client) {
  const keyOptions = {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256",modulusLength:2048,publicExponent:new Uint8Array([1,0,1])};
  const key = await crypto.subtle.generateKey(keyOptions,true,["sign","verify"]);
  const jwk = {...await crypto.subtle.exportKey("jwk",key.publicKey),kid:"browser-test"};
  const encode = data => Buffer.from(JSON.stringify(data)).toString("base64url");
  const now = Math.floor(Date.now()/1000);
  const value = encode({kid:jwk.kid,alg:"RS256"})+"."+encode({iss:admin.ACCESS_ISSUER,aud:[admin.ACCESS_AUD],
    nbf:now-1,exp:now+120,email:admin.ADMIN_EMAILS});
  const signed = await crypto.subtle.sign(keyOptions,key.privateKey,new TextEncoder().encode(value));
  const token = value+"."+Buffer.from(signed).toString("base64url");
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (url,...args) => url===admin.ACCESS_ISSUER+"/cdn-cgi/access/certs"
    ? Promise.resolve(Response.json({keys:[jwk]})) : originalFetch(url,...args);
  try {
    await client.send("Network.enable");
    await client.send("Network.setExtraHTTPHeaders",{headers:{"Cf-Access-Jwt-Assertion":token}});
    await client.send("Page.navigate",{url:origin+"/admin/"});
    await waitFor(()=>client.evaluate("Boolean(document.querySelector('#content .metric'))"));
    await client.evaluate("document.querySelector('[data-page=players]').click()");
    await waitFor(()=>client.evaluate("document.querySelector('#content table')!==null"));
    await client.evaluate("document.querySelector('input[name=q]').value='Chim Đa Thiết Bị';document.getElementById('filters').requestSubmit()");
    await waitFor(()=>client.evaluate("document.querySelector('#content table')?.rows.length===2"));
    assert.ok(await client.evaluate("document.querySelector('#content table').textContent.includes('Chim Đa Thiết Bị')"));
    await client.evaluate("Array.from(content.querySelectorAll('button')).find(b=>b.textContent==='Khóa').click()");
    assert.equal(await client.evaluate("actionDialog.open"),true);
    await client.evaluate("reason.value='Kiểm tra thao tác quản trị <b data-audit-test>văn bản</b>';actionForm.requestSubmit()");
    await waitFor(()=>client.evaluate("!actionDialog.open && content.textContent.includes('Đã khóa')"));
    await client.evaluate("document.querySelector('[data-page=audit-logs]').click()");
    await waitFor(()=>client.evaluate("content.textContent.includes('Kiểm tra thao tác quản trị')"));
    assert.equal(await client.evaluate("content.textContent.includes('<b data-audit-test>') && !content.querySelector('[data-audit-test]')"),true);
    assert.equal(await client.evaluate("document.documentElement.scrollWidth<=innerWidth"),true);
    console.log("Admin Dashboard in mobile Chrome passed signed Access, search, confirmation, ban and audit.");
    await client.evaluate("document.querySelector('[data-page=\"economy/overview\"]').click()");
    await waitFor(()=>client.evaluate("content.textContent.includes('Xu lưu hành')"));
    await capture(client,"local-admin-economy");
    await client.evaluate("Array.from(document.querySelectorAll('#filters button')).find(b=>b.textContent==='Tài sản').click()");
    await waitFor(()=>client.evaluate("Boolean(content.querySelector('details'))"));
    await client.evaluate("content.querySelector('details').open=true");
    await waitFor(()=>client.evaluate("Boolean(content.querySelector('details select'))"));
    for(const key of ["claims","sessions","actions"]){
      await client.evaluate("{const scope=content.querySelector('details select');scope.value="+JSON.stringify(key)+";scope.dispatchEvent(new Event('change'));}");
      await waitFor(()=>client.evaluate("!document.getElementById('status').textContent.includes('lỗi') && "+
        (key==="actions"?"content.querySelector('details').textContent.includes('Chưa có dữ liệu')":"Boolean(content.querySelector('details table'))")));
    }
    await client.evaluate("Array.from(document.querySelectorAll('#filters button')).find(b=>b.textContent==='Giao dịch').click()");
    await waitFor(()=>client.evaluate("Boolean(content.querySelector('details'))"));
    await client.evaluate("content.querySelector('details').open=true");
    await waitFor(()=>client.evaluate("Boolean(content.querySelector('textarea'))"));
    await client.evaluate("window.confirm=()=>true;content.querySelector('textarea').value='Kiểm thử ví cục bộ';content.querySelector('details button').click()");
    await waitFor(()=>client.evaluate("document.getElementById('status').textContent.includes('Đã ghi')"));
    await client.evaluate("content.querySelector('details').open=true");
    await waitFor(()=>client.evaluate("content.querySelector('details button')?.textContent.includes('khôi phục')"));
    await client.evaluate("content.querySelector('textarea').value='Khôi phục ví cục bộ';content.querySelector('details button').click()");
    await waitFor(()=>client.evaluate("document.getElementById('status').textContent.includes('Đã ghi') && !content.querySelector('textarea')"));
    await client.evaluate("Array.from(document.querySelectorAll('#filters button')).find(b=>b.textContent==='Nhật ký điều chỉnh').click()");
    await waitFor(()=>client.evaluate("content.textContent.includes('Khôi phục ví cục bộ')"));
    console.log("Admin Economy overview, ledger, reversal, restore and operation audit passed.");
  } finally { globalThis.fetch = originalFetch; }
}

try {
  const a=await browser(false), b=await browser(true);
  const screenshotPhase = process.env.PROFILE_SCREENSHOTS;
  if (screenshotPhase) await profileScreenshots(a,b,waitFor,screenshotPhase);
  if (screenshotPhase==="before") {
    console.log("Baseline screenshots captured.");
  } else if(economyPreview) {
    await previewEconomy(a,b);
  } else if (external) {
    await waitFor(()=>a.evaluate("Boolean(localStorage.getItem('flappy_v11_owner'))"));
    let verified = false;
    for (let attempt=0; attempt<3 && !verified; attempt++) {
      await a.evaluate("gameCanvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))");
      await delay(1800);
      verified = await a.evaluate("Online.api('profile/history').then(r=>r.rows.some(x=>x.score===0))");
    }
    assert.equal(verified,true);
    if (profilePreview) seedExtraScore();
    await foundationFlow(a,b);
    if (profilePreview) console.log("Preview frontend rendered with local API fixtures; D1 gameplay writes remained local.");
  } else {
  for (const client of [a,b]) {
    await client.evaluate("missionsBtn.click()");
    assert.equal(await client.evaluate("missionsTitle.textContent"),"Nhiệm vụ");
    assert.equal(await client.evaluate("getComputedStyle(missionsTitle).fontFamily === getComputedStyle(gameCanvas).fontFamily"),true);
    await client.send("DOM.enable");
    await client.send("CSS.enable");
    const {root}=await client.send("DOM.getDocument");
    const {nodeId}=await client.send("DOM.querySelector",{nodeId:root.nodeId,selector:"#missionsTitle"});
    const {fonts}=await client.send("CSS.getPlatformFontsForNode",{nodeId});
    assert.ok(fonts.some(font=>font.glyphCount>0));
    assert.ok(fonts.every(font=>!/courier|lastresort/i.test(font.familyName)));
    await client.evaluate("closeMissionsBtn.click()");
  }
  await waitFor(()=>DB.sql.prepare("SELECT COUNT(*) n FROM game_sessions").get().n===2);
  assert.equal(await a.evaluate("document.querySelector('#playerNameInput').value"),"Chim Việt");
  await a.evaluate("gameCanvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))");
  await waitFor(()=>DB.sql.prepare("SELECT COUNT(*) n FROM scores").get().n===1);
  await waitFor(()=>a.evaluate("onlineRecord.textContent.includes('New Online Record')"));
  await capture(a,"local-game-over");
  for(const client of [a,b]) {
    await client.evaluate("leaderboardBtn.click()");
    await waitFor(()=>client.evaluate("onlineRows.innerText.includes('Chim Việt')"));
    if(client===b)await capture(b,"local-board");
    assert.equal(await client.evaluate("document.documentElement.scrollWidth <= innerWidth"),true);
  }
  await a.evaluate("document.querySelector('[data-tab=local]').click();clearLeaderboardBtn.click();closeLeaderboardBtn.click();missionsBtn.click()");
  for(const type of ["bird","pipe","background"]){
    const count=await a.evaluate("document.querySelector('[data-category="+type+"]').click();missionsList.querySelectorAll('canvas').length");
    assert.equal(count,10);
  }
  assert.equal(await a.evaluate(`(async()=>{
    const decoder=new OfflineAudioContext(1,44100,44100);
    for(const encoded of Object.values(SOUND_SAMPLES)) {
      const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
      const sound=await decoder.decodeAudioData(bytes.buffer);
      if (!sound.getChannelData(0).some(v=>Math.abs(v)>0.01)) return false;
    }
    return Object.keys(SOUND_SAMPLES).length===5;
  })()`),true);
  await a.evaluate("closeMissionsBtn.click();muteBtn.click();muteBtn.click()");
  assert.equal(await a.evaluate("localStorage.getItem('flappy_bird_best_score_v1')"),"61");
  assert.equal(await a.evaluate("localStorage.getItem('flappy_bird_color_v1')"),"eagle");
  assert.equal(DB.sql.prepare("SELECT COUNT(*) n FROM scores").get().n,1);
  await b.send("Network.enable");
  await b.evaluate("closeLeaderboardBtn.click();window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}))");
  await b.send("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await waitFor(()=>b.evaluate("onlineRecord.textContent.includes('Chưa xác nhận online')"));
  await b.evaluate("leaderboardBtn.click()");
  await b.evaluate("refreshBoard.click()");
  await waitFor(()=>b.evaluate("onlineStatus.textContent.includes('Offline')"));
  await b.evaluate("closeLeaderboardBtn.click();gameCanvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))");
  await delay(2200);
  assert.equal(DB.sql.prepare("SELECT COUNT(*) n FROM scores").get().n,1);
  console.log("Two Chrome profiles, responsive board, local history, skins, mute controls, verified crash and offline finish passed.");
  await b.send("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  seedExtraScore();
  await foundationFlow(a,b);
  await adminBrowserFlow(b);
  const password = crypto.randomUUID();
  Object.assign(admin,{ADMIN_AUTH_MODE:"password",ADMIN_USERNAME:"browser-owner",ADMIN_PASSWORD_HASH:generateVerifier(password)});
  await b.send("Network.setExtraHTTPHeaders",{headers:{}});
  await b.send("Page.navigate",{url:origin+"/admin/"});
  await waitFor(()=>b.evaluate("Boolean(document.querySelector('#login'))"));
  assert.equal(await b.evaluate("document.documentElement.scrollWidth<=innerWidth"),true);
  await b.evaluate("show.click();username.value='browser-owner';password.value="+JSON.stringify(password)+";login.requestSubmit()");
  await waitFor(()=>b.evaluate("Boolean(document.querySelector('#content .metric')) && !sessions.hidden"));
  await b.evaluate("logout.click()");
  await waitFor(()=>b.evaluate("Boolean(document.querySelector('#login'))"));
  console.log("Password login, mobile layout, authenticated dashboard and logout passed.");
  await legacyLevelFixture(b);
  }
} finally {
  for(const release of cleanup.reverse())release();
  server.closeAllConnections();server.close();
}
