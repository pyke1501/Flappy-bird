import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtemp,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {serve} from "./local-runtime.mjs";
import {checkProfileText,profileContrast,profileScreenshots} from "./profile-contrast.mjs";
const profilePreview = process.env.TEST_PROFILE_PREVIEW === "1";
const external = profilePreview || process.env.TEST_FOUNDATION_PREVIEW === "1";
const admin = external ? {} : {ADMIN_HOST:"flappy-admin.test",ACCESS_ISSUER:"https://browser-test.cloudflareaccess.com",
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
    await evaluate(`localStorage.setItem("flappy_bird_best_score_v1","61");localStorage.setItem("flappy_bird_color_v1","eagle");localStorage.setItem("flappy_bird_player_name_v1","Chim Việt");localStorage.setItem("flappy_bird_leaderboard_v1",JSON.stringify([{name:"Cũ",score:61,color:"eagle",date:1}]));`);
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
    await client.evaluate("reason.value='Kiểm tra thao tác quản trị';actionForm.requestSubmit()");
    await waitFor(()=>client.evaluate("!actionDialog.open && content.textContent.includes('Đã khóa')"));
    await client.evaluate("document.querySelector('[data-page=audit-logs]').click()");
    await waitFor(()=>client.evaluate("content.textContent.includes('Kiểm tra thao tác quản trị')"));
    assert.equal(await client.evaluate("document.documentElement.scrollWidth<=innerWidth"),true);
    console.log("Admin Dashboard in mobile Chrome passed signed Access, search, confirmation, ban and audit.");
  } finally { globalThis.fetch = originalFetch; }
}

try {
  const a=await browser(false), b=await browser(true);
  const screenshotPhase = process.env.PROFILE_SCREENSHOTS;
  if (screenshotPhase) await profileScreenshots(a,b,waitFor,screenshotPhase);
  if (screenshotPhase==="before") {
    console.log("Baseline screenshots captured.");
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
  for(const client of [a,b]) {
    await client.evaluate("leaderboardBtn.click()");
    await waitFor(()=>client.evaluate("onlineRows.innerText.includes('Chim Việt')"));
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
  }
} finally {
  for(const release of cleanup.reverse())release();
  server.closeAllConnections();server.close();
}
