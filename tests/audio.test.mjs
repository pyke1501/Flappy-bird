import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";

const script = readFileSync("audio.js", "utf8");
const names = ["wing", "point", "hit"];

function fixture({ failAsset, blockResume = false } = {}) {
  const loads = [];
  const decodes = [];
  const voices = [];
  let contexts = 0;
  let now = 0;
  const gain = () => ({ gain: {}, connect() {}, disconnect() {} });
  class AudioContext {
    state = "suspended";
    constructor() { contexts++; }
    createGain() { return gain(); }
    resume() {
      if (blockResume) return Promise.reject(new Error("Autoplay blocked"));
      this.state = "running";
      this.onstatechange?.();
      return Promise.resolve();
    }
    async decodeAudioData(name) {
      decodes.push(name);
      if (failAsset === "decode") throw Error("Invalid MP3");
      return name;
    }
    createBufferSource() {
      return {
        connect() {},
        start() { voices.push(this); },
        stop() { this.stopped = true; },
        disconnect() { this.disconnected = true; },
      };
    }
  }
  const SoundEngine = runInNewContext(script + "\nSoundEngine", {
    window: { AudioContext },
    AbortSignal,
    performance: { now: () => now },
    async fetch(url) {
      const name = url.match(/flappy_(\w+)\.mp3$/)[1];
      loads.push(name);
      if (failAsset === "timeout") throw new DOMException("Timed out", "TimeoutError");
      return { ok: failAsset !== "404", arrayBuffer: async () => name };
    },
  });
  return { engine: new SoundEngine(), loads, decodes, voices, contexts: () => contexts,
    advance: ms => { now += ms; } };
}

test("build ships exactly the three source MP3 files and drops the old sample script", () => {
  assert.deepEqual(readdirSync("web-build/assets/sounds").sort(),
    names.map(name => `flappy_${name}.mp3`).sort());
  for (const name of names) {
    const asset = `assets/sounds/flappy_${name}.mp3`;
    assert.deepEqual(readFileSync("web-build/"+asset), readFileSync(asset));
  }
  assert.equal(existsSync("web-build/sound-samples.js"), false);
});

test("one context, bounded polyphony, immediate hit, reuse and release across rounds", async () => {
  const { engine, loads, decodes, voices, contexts } = fixture();
  assert.deepEqual(loads, names);
  engine.unlock();
  engine.play("wing", true);
  await setImmediate();
  for (let i = 1; i < 10; i++) engine.play("wing");
  for (let i = 0; i < 5; i++) engine.play("point");
  engine.play("hit");
  assert.deepEqual(voices.map(v => v.buffer), [...Array(10).fill("wing"), ...Array(5).fill("point"), "hit"]);
  assert.equal(voices.filter(v => !v.stopped).length, 4);
  voices.at(-1).onended();
  assert.equal(voices.at(-1).disconnected, true);
  for (let run = 0; run < 25; run++) {
    engine.stopAll();
    engine.unlock();
    engine.play("wing", true);
    engine.play("hit");
  }
  engine.setMuted(true);
  for (const name of names) engine.play(name);
  assert.equal(voices.length, 66);
  assert.ok(voices.every(v => v.disconnected));
  engine.toggleMute();
  assert.equal(voices.length, 66);
  assert.equal(contexts(), 1);
  assert.deepEqual(loads, names);
  assert.deepEqual(decodes, names);
});

test("mute, reset, collision and expiry discard a deferred first flap", async () => {
  const actions = [
    ({ engine }) => { engine.setMuted(true); engine.setMuted(false); },
    ({ engine }) => engine.stopAll(),
    ({ engine }) => engine.play("hit"),
    ({ advance }) => advance(161),
  ];
  for (const action of actions) {
    const testAudio = fixture();
    testAudio.engine.unlock();
    testAudio.engine.play("wing", true);
    action(testAudio);
    await setImmediate();
    assert.equal(testAudio.voices.length, 0);
  }
});

test("missing assets, corrupt MP3, network timeouts and autoplay rejection remain silent", async () => {
  for (const options of [{failAsset:"404"}, {failAsset:"decode"}, {failAsset:"timeout"}, {blockResume:true}]) {
    const { engine, loads, voices } = fixture(options);
    engine.unlock();
    engine.play("wing", true);
    await setImmediate();
    engine.play("point");
    engine.play("hit");
    assert.deepEqual(loads, names);
    assert.equal(voices.length, 0);
  }
});
