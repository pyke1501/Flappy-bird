import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";

const sizes = [[320,568],[360,800],[390,844],[430,932],[768,1024],[1366,768],[1920,1080]];
const tabs = ["overview","stats","security","sync","wallet","level"];
const openTab = (client,name) => client.evaluate("profileTabs.querySelector('[data-tab="+name+"]').click()");
const resize = (client,width,height) => client.send("Emulation.setDeviceMetricsOverride",{
  width,height,deviceScaleFactor:1,mobile:width<=768
});

function computedContrast(selector) {
  const color = value => value.match(/[\d.]+/g).map(Number);
  const blend = (top,bottom,opacity) => bottom.map((c,i)=>opacity*top[i]+(1-opacity)*c);
  const luminance = value => value.map(c=>c/255).map(c=>c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4)
    .reduce((result,channel,i)=>result+channel*[.2126,.7152,.0722][i],0);
  const ratio = (a,b) => (Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
  function background(element) {
    const value = color(getComputedStyle(element).backgroundColor);
    if (value.length===3) return value;
    const behind = element.parentElement ? background(element.parentElement) : [255,255,255];
    return blend(value,behind,value[3]);
  }
  const dialog = document.querySelector("#profileDialog");
  const results = [];
  for (const element of dialog.querySelectorAll(selector)) {
    const {color:foreground,opacity,visibility,boxShadow,outlineColor,outlineStyle} = getComputedStyle(element);
    if (!element.getClientRects().length || visibility!=="visible") continue;
    const directText = [...element.childNodes].some(n=>n.nodeType===Node.TEXT_NODE && n.textContent.trim());
    const control = element.matches("input:not([type=checkbox]),select");
    const bar = element.matches(".profile-bars span");
    if (!directText && !control && !bar) continue;
    const behind = background(element.parentElement);
    const fill = background(element);
    const surface = blend(fill,behind,Number(opacity));
    const paint = color(foreground);
    const ink = blend(blend(paint,fill,paint[3] ?? 1),behind,Number(opacity));
    results.push({
      name:element.id || (bar ? "chart bar" : element.tagName),
      ratio:bar ? ratio(surface,behind) : ratio(ink,surface),
      minimum:bar ? 3 : 4.5,
      focus:boxShadow!=="none" && outlineStyle!=="none" ? ratio(color(outlineColor).slice(0,3),surface) : null
    });
  }
  return results;
}

export async function checkProfileText(client,label,selector="*",summary) {
  const samples = await client.evaluate(`(${computedContrast})(${JSON.stringify(selector)})`);
  assert.ok(samples.length,label+" has visible text or a graphic");
  for (const sample of samples) {
    assert.ok(sample.ratio>=sample.minimum,`${label} ${sample.name}: ${sample.ratio.toFixed(2)} < ${sample.minimum}`);
    if (summary) summary[sample.minimum===3 ? "graphic" : "text"] =
      Math.min(summary[sample.minimum===3 ? "graphic" : "text"],sample.ratio);
  }
  return samples;
}

export async function profileScreenshots(a,b,waitFor,phase) {
  const folder = "artifacts/profile-contrast";
  await mkdir(folder,{recursive:true});
  for (const [label,client,width,height] of [["desktop",a,1366,768],["mobile",b,390,844]]) {
    await resize(client,width,height);
    await client.evaluate("profileBtn.click()");
    await waitFor(()=>client.evaluate("profileOnline.children.length>0"));
    const samples = await client.evaluate(`(${computedContrast})('#profileOnline dt,#profileOnline dd,#profileLocal dt,#profileLocal dd,#profileClose')`);
    const {data} = await client.send("Page.captureScreenshot",{format:"png"});
    await writeFile(`${folder}/${phase}-${label}.png`,Buffer.from(data,"base64"));
    console.log(`${phase} ${label}: light cards ${Math.min(...samples.filter(s=>s.name!=="profileClose").map(s=>s.ratio)).toFixed(2)}:1, close ${samples.find(s=>s.name==="profileClose").ratio.toFixed(2)}:1`);
    await client.evaluate("profileClose.click()");
  }
}

export async function profileContrast(client,waitFor) {
  const summary = {text:Infinity,graphic:Infinity};
  for (const [width,height] of sizes) {
    await resize(client,width,height);
    assert.deepEqual(await client.evaluate("[innerWidth,innerHeight]"),[width,height]);
    for (const tab of tabs) {
      await openTab(client,tab);
      const ready = {
        overview:"profileOnline.children.length>0",
        stats:"profileMetrics.children.length>0 && profileHistory.children.length>0",
        security:"profileDevices.children.length>0",
        sync:"Boolean(profileConnection.textContent)",
        wallet:"Boolean(walletHistory.textContent)",
        level:"Boolean(levelRules.textContent)"
      };
      await waitFor(()=>client.evaluate(ready[tab]));
      if (tab==="stats") await client.evaluate("profileChart.querySelector('details').open=true");
      const fit = await client.evaluate("document.documentElement.scrollWidth<=innerWidth && profileDialog.scrollWidth<=profileDialog.clientWidth+1");
      assert.equal(fit,true,`${width}×${height} ${tab} fits the viewport`);
      await checkProfileText(client,`${width}×${height} ${tab}`,"*",summary);
    }
  }
  await resize(client,390,844);
  await openTab(client,"stats");
  await waitFor(()=>client.evaluate("profileChart.querySelectorAll('.profile-bars span').length===21"));
  await client.evaluate("profileDays.value='30';profileDays.dispatchEvent(new Event('change'))");
  await waitFor(()=>client.evaluate("profileChart.querySelectorAll('.profile-bars span').length===90"));
  await checkProfileText(client,"30-day chart","*",summary);
  await client.evaluate("profileDays.value='7';profileDays.dispatchEvent(new Event('change'))");
  await openTab(client,"sync");
  await waitFor(()=>client.evaluate("profileConnection.dataset.tone==='success'"));
  await client.send("DOM.enable");
  await client.send("CSS.enable");
  const {root} = await client.send("DOM.getDocument");
  for (const selector of ["#profileSync","#profileClose","#profileTabs [aria-pressed=true]"]) {
    const {nodeId} = await client.send("DOM.querySelector",{nodeId:root.nodeId,selector});
    for (const state of ["hover","active","focus-visible"]) {
      await client.send("CSS.forcePseudoState",{nodeId,forcedPseudoClasses:[state]});
      const [sample] = await checkProfileText(client,state,selector,summary);
      if (state==="focus-visible") assert.ok(sample.focus>=3,selector+" has a visible focus outline");
    }
    await client.send("CSS.forcePseudoState",{nodeId,forcedPseudoClasses:[]});
  }
  await client.send("Network.enable");
  await client.send("Network.setBlockedURLs",{urls:["*/api/sync/state"]});
  const loading = await client.evaluate(`(() => {
    profileSync.click();
    return {tone:profileConnection.dataset.tone,ratio:(${computedContrast})("#profileConnection")[0].ratio};
  })()`);
  assert.equal(loading.tone,"neutral");
  assert.ok(loading.ratio>=4.5,"loading text meets AA");
  summary.text = Math.min(summary.text,loading.ratio);
  await waitFor(()=>client.evaluate("profileConnection.dataset.tone==='error'"));
  await checkProfileText(client,"sync error","#profileConnection",summary);
  await client.send("Network.setBlockedURLs",{urls:[]});
  await client.send("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await waitFor(()=>client.evaluate("profileConnection.dataset.tone==='warning'"));
  await checkProfileText(client,"offline","#profileConnection",summary);
  await client.send("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await waitFor(()=>client.evaluate("profileConnection.dataset.tone==='success'"));
  await checkProfileText(client,"sync success","#profileConnection",summary);
  await openTab(client,"overview");
  await waitFor(()=>client.evaluate("profileOnline.children.length>0"));
  console.log(`Profile contrast: 7 viewports, 6 tabs, text ≥ ${summary.text.toFixed(2)}:1, chart bars ≥ ${summary.graphic.toFixed(2)}:1.`);
}
