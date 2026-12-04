import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { proceedToReady } from "./browser-welcome.mjs";

export async function audioBrowserFlow(client, origin, waitFor) {
  const { evaluate, send } = client;
  await proceedToReady(client,waitFor);
  await evaluate(`(()=>{
    window.audioQA = { events: [], starts: [], engine: null };
    const play = SoundEngine.prototype.play;
    SoundEngine.prototype.play = function (name, first) {
      audioQA.events.push(name);
      return play.call(this, name, first);
    };
    const unlock = SoundEngine.prototype.unlock;
    SoundEngine.prototype.unlock = function () {
      audioQA.engine = this;
      return unlock.call(this);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      audioQA.starts.push([...audioQA.engine.effects].find(([, effect]) => effect.buffer === this.buffer)?.[0]);
    };
    Online.take = () => ({ seed: 1234 });
    Online.finish = (_, ticks, flaps) => { audioQA.replay = { ticks, flaps }; };
  })()`);
  const count = name => evaluate(`audioQA.starts.filter(x=>x===${JSON.stringify(name)}).length`);
  const phase = state => evaluate(`document.querySelector('.cabinet').dataset.phase === '${state}'`);
  const flap = () => evaluate("gameCanvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))");
  const activeVoices = () => evaluate("[...audioQA.engine.effects.values()].reduce((n,e)=>n+e.active.size,0)");
  const resources = () => evaluate(
    "performance.getEntriesByType('resource').filter(r=>r.name.includes('/assets/sounds/')).map(r=>r.name.split('/').at(-1)).sort()"
  );
  await waitFor(async () => (await resources()).length === 3);
  for (const [open, close] of [["profileBtn","profileClose"],["skinsBtn","closeMissionsBtn"],
    ["leaderboardBtn","closeLeaderboardBtn"],["missionsBtn","closeMissionsBtn"]]) {
    await evaluate(`${open}.click(); window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'})); ${close}.click()`);
  }
  assert.deepEqual(await evaluate("audioQA.events"), []);
  await evaluate("gameCanvas.focus()");
  await send("Input.dispatchKeyEvent", { type:"keyDown", code:"Space", key:" ", windowsVirtualKeyCode:32 });
  await send("Input.dispatchKeyEvent", { type:"keyUp", code:"Space", key:" ", windowsVirtualKeyCode:32 });
  await waitFor(() => phase("PLAYING"));
  await waitFor(async () => (await count("wing")) === 1);
  const decoded = await waitFor(() => evaluate(`(()=>{
    const buffers = [...audioQA.engine.effects.values()].map(effect=>effect.buffer);
    if (buffers.some(buffer=>!buffer)) return null;
    return buffers.map(buffer=>({ duration:buffer.duration, audible:buffer.getChannelData(0).some(sample=>Math.abs(sample)>0.01) }));
  })()`));
  assert.ok(decoded.every(({ duration, audible }) => duration > 0.2 && duration < 1.1 && audible));
  await evaluate(`(()=>{
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space', repeat:true}));
    for(let i=0;i<9;i++) gameCanvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
  })()`);
  assert.deepEqual(await evaluate("audioQA.events"), Array(10).fill("wing"));
  assert.equal(await count("wing"), 10);
  assert.ok((await activeVoices()) <= 2);
  await evaluate(`(()=>{
    const step = Flight.step;
    Flight.step = run => {
      const pipe = run.pipes.find(p=>p.x+52>56);
      if(run.score<5 && run.y>(pipe?pipe.topHeight+64:185) && run.vy>0) {
        gameCanvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
      }
      step(run);
    };
  })()`);
  await waitFor(() => phase("GAME_OVER"));
  assert.equal(await count("point"), 5);
  assert.equal(await count("hit"), 1);
  assert.deepEqual(await evaluate(`(()=>{
    const { ticks, flaps } = audioQA.replay;
    const enabled = Flight.verify(1234,ticks,flaps);
    audioQA.engine.setMuted(true);
    const muted = Flight.verify(1234,ticks,flaps);
    audioQA.engine.setMuted(false);
    return [enabled,muted];
  })()`), [5, 5]);
  await delay(400);
  assert.equal(await count("hit"), 1);
  await send("Network.enable");
  await send("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await evaluate("audioQA.engine.play('point')");
  assert.equal(await count("point"), 6, "a decoded point buffer still plays offline");
  await evaluate("playAgain.click(); Online.take=()=>null");
  assert.equal(await activeVoices(), 0);
  await flap();
  await waitFor(() => phase("PLAYING"));
  await waitFor(() => phase("GAME_OVER"));
  assert.equal(await count("hit"), 2);
  await delay(400);
  await evaluate("muteBtn.click(); playAgain.click()");
  const startsBeforeMute = await evaluate("audioQA.starts.length");
  await flap();
  await waitFor(() => phase("PLAYING"));
  await waitFor(() => phase("GAME_OVER"));
  assert.equal(await evaluate("audioQA.starts.length"), startsBeforeMute);
  assert.equal(await activeVoices(), 0);
  assert.deepEqual(await resources(), ["flappy_hit.mp3","flappy_point.mp3","flappy_wing.mp3"]);
  await send("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await send("Page.navigate",{url:origin});
  await waitFor(() => evaluate("document.querySelector('#muteBtn')?.getAttribute('aria-pressed') === 'true'"));
  await evaluate("muteBtn.click()");
  await send("Page.navigate",{url:origin});
  await waitFor(() => evaluate("document.querySelector('#muteBtn')?.getAttribute('aria-pressed') === 'false'"));
  console.log("Audio: real MP3 decode and source starts, 10 initial flaps, 5 points, one hit/run, silent modal and mute, offline replay, and three resource loads.");
  console.log("Decoded durations (wing, point, hit): "+decoded.map(item=>item.duration.toFixed(3)).join(", ")+" s.");
}
