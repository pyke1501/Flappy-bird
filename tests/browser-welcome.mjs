import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const sizes = [[320,568],[360,800],[390,844],[430,932],[768,1024],[1366,768],[1920,1080],[844,390],[568,320]];
const phase = "document.querySelector('.cabinet').dataset.phase";

export async function welcomeCapture(client, name) {
  if (process.env.WELCOME_SCREENSHOTS !== "1") return;
  const folder = "artifacts/welcome-v124";
  await mkdir(folder,{recursive:true});
  const {data} = await client.send("Page.captureScreenshot",{format:"png"});
  await writeFile(`${folder}/${name}.png`,Buffer.from(data,"base64"));
}

export async function proceedToReady(client, waitFor) {
  if (await client.evaluate(phase) !== "WELCOME") return;
  await client.evaluate("welcomePlay.click()");
  await waitFor(()=>client.evaluate(phase+"==='READY'"));
}

function resize(client,width,height) {
  return client.send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<=768});
}

async function key(client, name, code, virtualKey) {
  const params = {key:name,code,windowsVirtualKeyCode:virtualKey};
  await client.send("Input.dispatchKeyEvent",{type:"keyDown",...params,...(code==="Enter"?{text:"\r",unmodifiedText:"\r"}:{})});
  await client.send("Input.dispatchKeyEvent",{type:"keyUp",...params});
}

export async function welcomeBrowserFlow(desktop, mobile, waitFor, sessionCount) {
  for (const client of [desktop,mobile]) {
    assert.equal(await client.evaluate(phase),"WELCOME");
    await waitFor(()=>client.evaluate("document.querySelector('#welcomeTitle img')?.naturalWidth > 0"));
    await client.evaluate(`(()=>{
      window.welcomeSounds = 0;
      const original = SoundEngine.prototype.play;
      SoundEngine.prototype.play = function (...args) {
        if (document.querySelector('.cabinet').dataset.phase === 'WELCOME') welcomeSounds++;
        return original.apply(this,args);
      };
      window.dispatchEvent(new Event('online'));
      document.dispatchEvent(new Event('visibilitychange'));
    })()`);
  }
  for (const [width,height] of sizes) {
    await resize(desktop,width,height);
    assert.ok(await desktop.evaluate(`(()=>{
      const frame=gameCanvas.getBoundingClientRect();
      const rect=id=>document.getElementById(id).getBoundingClientRect();
      const [play,profile,board,mute]=['welcomePlay','welcomeProfile','welcomeBoard','muteBtn'].map(rect);
      return gameCanvas.inert && gameCanvas.width===288 && gameCanvas.height===512 &&
        getComputedStyle(gameMenu).display==='none' &&
        [play,profile,board,mute].every(r=>r.left>=frame.left && r.right<=frame.right && r.top>=frame.top && r.bottom<=frame.bottom) &&
        [play,profile,board].every(r=>r.height>=44) && play.bottom<=profile.top && profile.right<=board.left &&
        document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight;
    })()`),`${width}×${height} Welcome layout`);
    await welcomeCapture(desktop,`welcome-${width}x${height}`);
  }
  await resize(desktop,1366,768);
  await resize(mobile,390,844);
  await mobile.evaluate("welcomeProfile.click()");
  await waitFor(()=>mobile.evaluate("profileDialog.open && !profileRename.disabled"));
  assert.equal(await mobile.evaluate("profileTabs.querySelectorAll('button').length"),6);
  await welcomeCapture(mobile,"welcome-profile");
  await mobile.evaluate("profileRename.focus(); gameCanvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))");
  await key(mobile," ","Space",32);
  await key(mobile,"Escape","Escape",27);
  await waitFor(()=>mobile.evaluate("!profileDialog.open && document.activeElement===welcomeProfile"));
  assert.equal(await mobile.evaluate(phase),"WELCOME");
  await mobile.evaluate("welcomeBoard.click()");
  await waitFor(()=>mobile.evaluate("leaderboardModal.open && onlineStatus.textContent.includes('Bạn')"));
  await welcomeCapture(mobile,"welcome-leaderboard");
  for (const period of ["daily","weekly","all"]) {
    await mobile.evaluate(`onlinePeriod.value='${period}';onlinePeriod.dispatchEvent(new Event('change'))`);
    await waitFor(()=>mobile.evaluate("onlineStatus.textContent.includes('Bạn')"));
  }
  await key(mobile,"Escape","Escape",27);
  await waitFor(()=>mobile.evaluate("!leaderboardModal.open && document.activeElement===welcomeBoard"));
  assert.equal(await mobile.evaluate(phase),"WELCOME");
  await mobile.evaluate("muteBtn.click(); muteBtn.click()");
  assert.equal(await mobile.evaluate("welcomeSounds"),0);
  if (sessionCount) assert.equal(sessionCount(),0,"Welcome and its modals do not create sessions");

  await desktop.send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  const still=await desktop.evaluate("gameCanvas.toDataURL()");
  await delay(150);
  assert.equal(await desktop.evaluate("gameCanvas.toDataURL()"),still);
  assert.equal(await desktop.evaluate("getComputedStyle(welcomeScreen).transitionDuration"),"0s");
  await desktop.send("Emulation.setEmulatedMedia",{features:[]});

  await key(desktop,"Tab","Tab",9);
  assert.equal(await desktop.evaluate("document.activeElement===welcomePlay"),true);
  await key(desktop,"Enter","Enter",13);
  assert.equal(await desktop.evaluate(phase),"READY");
  assert.equal(await desktop.evaluate("document.activeElement===gameCanvas"),true);
  await waitFor(()=>desktop.evaluate("getComputedStyle(welcomeScreen).visibility==='hidden'"));
  await welcomeCapture(desktop,"ready");
  await mobile.evaluate("welcomeBoard.blur()");
  await key(mobile," ","Space",32);
  assert.equal(await mobile.evaluate(phase),"READY");
  await mobile.send("Input.dispatchKeyEvent",{type:"keyDown",key:" ",code:"Space",windowsVirtualKeyCode:32,autoRepeat:true});
  assert.equal(await mobile.evaluate(phase),"READY");
  assert.equal(await mobile.evaluate("welcomeSounds"),0);
  console.log("Welcome: nine captured layouts when enabled, two existing modals, focus, Space/Enter, reduced motion and zero early sessions.");
}

export async function welcomeAssetFailure(client, mode, waitFor) {
  if (mode === "slow") {
    assert.equal(await client.evaluate("document.querySelector('#welcomeTitle img').complete"),false);
  } else {
    await waitFor(()=>client.evaluate("!document.querySelector('#welcomeTitle img') && welcomeTitle.textContent==='FLAPPY BIRD'"));
  }
  assert.equal(await client.evaluate(phase),"WELCOME");
  const {x,y}=await client.evaluate(`(()=>{
    const r=welcomePlay.getBoundingClientRect();
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  })()`);
  await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
  await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await waitFor(()=>client.evaluate(phase+"==='READY'"));
  assert.equal(await client.evaluate(phase),"READY");
}

export async function welcomeOffline(client, waitFor) {
  await client.send("Network.enable");
  await client.send("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  assert.ok(await client.evaluate("document.querySelector('#welcomeTitle img').naturalWidth>0 && !navigator.onLine"));
  await proceedToReady(client,waitFor);
  await client.evaluate("gameCanvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))");
  await waitFor(()=>client.evaluate(phase+"==='PLAYING'"));
  await waitFor(()=>client.evaluate(phase+"==='GAME_OVER' && rewardHeading.textContent.includes('Ngoại tuyến')"));
  await delay(400);
  await client.evaluate("playAgain.click()");
  await waitFor(()=>client.evaluate(phase+"==='READY' && welcomeScreen.inert"));
}
