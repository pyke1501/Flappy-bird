import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const directory=process.env.SHOP_SCREENSHOT_DIR || (process.env.SHOP_ART_REVIEW==="1"
  ? "artifacts/art-overhaul-review/final" : "artifacts/world-of-cosmetics");
const phase=state=>`document.querySelector('.cabinet').dataset.phase==='${state}'`;

export async function shopCapture(client,name) {
  if(process.env.SHOP_SCREENSHOTS!=="1") return;
  await mkdir(directory,{recursive:true});
  const {data}=await client.send("Page.captureScreenshot",{format:"png"});
  await writeFile(`${directory}/${name}.png`,Buffer.from(data,"base64"));
}

async function artSheet(client,catalog) {
  if(process.env.SHOP_SCREENSHOTS!=="1") return;
  await mkdir(directory,{recursive:true});
  const images=await client.evaluate(`(()=>{
    const data=${JSON.stringify(catalog)};
    const sheet=document.createElement("canvas");
    sheet.width=840;sheet.height=1040;
    const board=sheet.getContext("2d");
    board.fillStyle="#1c2339";board.fillRect(0,0,840,1040);
    const thumb=document.createElement("canvas");thumb.width=170;thumb.height=66;
    const t=thumb.getContext("2d");
    const preview=document.createElement("canvas");preview.width=288;preview.height=218;
    const c=preview.getContext("2d"),images={};
    board.font="600 13px system-ui";
    data.collections.forEach((collection,index)=>{
      const parts=["bird","pipe","background","trail"].map(slot=>
        data.items.find(item=>item.collection_id===collection.id && item.slot===slot));
      const y=index*102+4;
      board.fillStyle="#ffe4ab";board.fillText(collection.name,12,y+14);
      parts.forEach((item,slot)=>{
        CosmeticArt.thumb(t,item,180);
        const x=12+slot*205;
        board.drawImage(thumb,x,y+19);
        board.fillStyle="#fff7e1";board.fillText(item.name,x,y+99);
      });
      CosmeticArt.preview(c,Object.fromEntries(parts.map(i=>[i.slot,i.id])),440);
      images[collection.id]=preview.toDataURL("image/png").split(",")[1];
    });
    return {"contact-sheet":sheet.toDataURL("image/png").split(",")[1],...images};
  })()`);
  for(const [name,bytes] of Object.entries(images))
    await writeFile(`${directory}/${name==="contact-sheet"?name:"preview-"+name}.png`,Buffer.from(bytes,"base64"));
}

export async function shopBrowserFlow(client,db,waitFor) {
  const {evaluate,send}=client;
  assert.ok(await evaluate("CosmeticArt.ready.then(r=>r.length===4 && r.every(asset=>asset.status==='fulfilled'))"),
    "All four production art sheets decode");
  await waitFor(()=>evaluate("Boolean(localStorage.getItem('flappy_v11_owner'))"));
  const account=await evaluate("Online.api('shop/me')");
  const catalog=await evaluate("Online.api('shop/catalog')");
  const playerId=db.sql.prepare("SELECT player_id FROM player_profiles WHERE public_code=?").get(account.owner).player_id;
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await shopCapture(client,"welcome");
  await evaluate("welcomePlay.click();skinsBtn.click();showWorldShop.click()");
  await waitFor(()=>evaluate("shopGrid.querySelectorAll('[data-item]').length >= 10"));
  for(const [width,height] of [[320,568],[360,800],[390,844],[430,932],[768,1024],[1366,768],[1920,1080],[844,390],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<=768});
    assert.ok(await evaluate("missionsDialog.scrollWidth<=missionsDialog.clientWidth+2 && document.documentElement.scrollWidth<=innerWidth"),
      `${width}×${height} Shop layout`);
    await shopCapture(client,`shop-${width}x${height}`);
  }
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await evaluate("shopTabs.querySelector('[data-view=pipe]').click();shopRarity.value='Common';shopRarity.dispatchEvent(new Event('change',{bubbles:true}))");
  assert.equal(await evaluate("shopGrid.querySelectorAll('[data-item]').length"),2);
  await shopCapture(client,"shop-filters");
  await evaluate("shopGrid.querySelector('[data-item=vietnam-pipe]').click()");
  await waitFor(()=>evaluate("!shopBuy.hidden && shopBuy.disabled && shopDetailText.textContent.includes('Thiếu')"));
  assert.equal(await evaluate(phase("READY")),true);
  await shopCapture(client,"insufficient-coins");
  db.sql.prepare("INSERT INTO economy_transactions(id,player_id,kind,coins,xp,created_at) VALUES(?,?,'LEGACY_GRANT',60000,0,?)")
    .run("shop-fixture:"+playerId,playerId,Date.now());
  await evaluate("shopCloseDetail.click();showLegacySkins.click();showWorldShop.click()");
  await waitFor(()=>evaluate("shopBalance.textContent.includes('60.000')"));
  await evaluate("shopGrid.querySelector('[data-item=vietnam-pipe]').click()");
  await waitFor(()=>evaluate("!shopBuy.hidden && !shopBuy.disabled"));
  await shopCapture(client,"live-preview");
  await evaluate("shopBuy.click()");
  await waitFor(()=>evaluate("shopStatus.textContent.includes('Đã mua') && !shopEquip.hidden"));
  await shopCapture(client,"purchase-success");
  await evaluate("shopEquip.click()");
  await waitFor(()=>evaluate("Shop.active().pipe==='vietnam-pipe'"));
  await evaluate("shopTabs.querySelector('[data-view=owned]').click();shopHistoryButton.click()");
  await waitFor(()=>evaluate("shopHistory.textContent.includes('Tre Việt')"));
  await shopCapture(client,"inventory");
  await evaluate("shopGrid.querySelector('[data-item=vietnam-pipe]').click()");
  await shopCapture(client,"equipped");
  assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM shop_purchases").get().n,1);
  assert.equal(db.sql.prepare("SELECT spent FROM player_wallets WHERE player_id=?").get(playerId).spent,90);
  await artSheet(client,catalog);
  const perf=await client.evaluate(`(()=>{
    const canvas=document.createElement("canvas");canvas.width=288;canvas.height=512;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    const themes=${JSON.stringify(catalog.collections.map(row=>row.id))};
    const slots=["bird","pipe","background","trail"];
    const samples=[];
    for(const id of themes) {
      const outfit=Object.fromEntries(slots.map(slot=>[slot,id+"-"+slot]));
      for(let tick=0;tick<30;tick++) {
        const start=performance.now();
        CosmeticArt.preview(ctx,outfit,tick*16.7);
        ctx.getImageData(0,0,1,1);
        if(tick>=5)samples.push(performance.now()-start);
      }
    }
    samples.sort((a,b)=>a-b);
    return {frames:samples.length,p95:samples[Math.ceil(samples.length*.95)-1]};
  })()`);
  console.log(`Canvas reference draw: ${perf.frames} frames at 288×512, p95 ${perf.p95.toFixed(2)} ms (headless, excludes game/DOM).`);

  const replay=await evaluate(`(()=>{
    const run=Flight.create(1234);
    while(!run.crash) Flight.step(run);
    return {ticks:run.ticks,score:run.score};
  })()`);
  for(const collection of catalog.collections) {
    await evaluate(`(async()=>{
      const quote=await Online.api('shop/quote','POST',{target:${JSON.stringify(collection.id)},kind:'collection'});
      await Online.api('shop/purchases','POST',{kind:quote.kind,target:quote.target,version:quote.version,
        price:quote.price,items:quote.items,key:crypto.randomUUID()});
      const account=await Online.api('shop/me');
      const list=await Online.api('shop/catalog');
      const slots=Object.fromEntries(list.items.filter(row=>row.collection_id===quote.target).map(row=>[row.slot,row.id]));
      await Online.api('shop/equipment','PUT',{slots,revision:account.revision});
      window.dispatchEvent(new Event('online'));
    })()`);
    await waitFor(()=>evaluate(`Shop.active().bird==='${collection.id}-bird'`));
    assert.equal(await evaluate(`Flight.verify(1234,${replay.ticks},[])`),replay.score);
    if(process.env.SHOP_SCREENSHOTS==="1") {
      await evaluate("closeMissionsBtn.click()");
      await send("Network.enable");
      await send("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
      await evaluate("gameCanvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))");
      await waitFor(()=>evaluate(phase("PLAYING")));
      await delay(580);
      if (process.env.SHOP_ART_REVIEW==="1") {
        await evaluate("gameCanvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))");
        await delay(160);
        assert.ok(await evaluate(phase("PLAYING")));
        for(let sample=0;sample<(collection.id==="vietnam"?5:1);sample++) {
          assert.ok(await evaluate(phase("PLAYING")));
          await shopCapture(client,collection.id+"-flight-"+sample);
          if(sample===0) await shopCapture(client,"gameplay-"+collection.id);
          await delay(35);
        }
      }
      if(process.env.SHOP_ART_REVIEW!=="1") await shopCapture(client,"gameplay-"+collection.id);
      await waitFor(()=>evaluate(phase("GAME_OVER")));
      await delay(400);await evaluate("playAgain.click()");
      await waitFor(()=>evaluate(phase("READY")));
      await send("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    }
  }
  assert.equal(db.sql.prepare("SELECT COUNT(*) n FROM player_inventory WHERE player_id=?").get(playerId).n,40);
  console.log("Shop: 9 layouts, preview, filters, balance, purchase, history, equipment and all 10 collections passed.");
}
