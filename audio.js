const GAME_SOUNDS = {
  wing: { volume: 0.18, voices: 2 },
  point: { volume: 0.20, voices: 1 },
  hit: { volume: 0.32, voices: 1 },
};

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.firstWingUntil = 0;
    this.effects = new Map(Object.entries(GAME_SOUNDS).map(([name, settings]) => [
      name, { ...settings, bytes: this.load(name), buffer: null, active: new Set() },
    ]));
  }

  async load(name) {
    try {
      if (window.desktopAudio) return await window.desktopAudio.read(name);
      const response = await fetch(`assets/sounds/flappy_${name}.mp3`, { signal: AbortSignal.timeout?.(8000) });
      if (response.ok) return await response.arrayBuffer();
    } catch {
      // Missing or unavailable audio leaves the game playable.
    }
    return null;
  }

  unlock() {
    if (this.muted) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.output = this.ctx.createGain();
        this.output.gain.value = 0.9;
        this.output.connect(this.ctx.destination);
        this.ctx.onstatechange = () => this.flushFirstWing();
        for (const effect of this.effects.values()) void this.decode(effect);
      }
      if (this.ctx.state === "suspended" || this.ctx.state === "interrupted") {
        void this.ctx.resume().catch(() => {});
      }
    } catch {
      // An audio device or autoplay failure must not break input.
    }
  }

  async decode(effect) {
    try {
      const bytes = await effect.bytes;
      effect.bytes = null;
      if (bytes) effect.buffer = await this.ctx.decodeAudioData(bytes);
      this.flushFirstWing();
    } catch {
      // A broken asset only silences its own effect.
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) this.stopAll();
  }

  toggleMute() {
    this.setMuted(!this.muted);
    if (!this.muted) this.unlock();
    return this.muted;
  }

  play(name, firstFlap = false) {
    if (this.muted || !this.ctx) return;
    if (name === "wing" || name === "hit") this.firstWingUntil = 0;
    const effect = this.effects.get(name);
    if (effect.buffer && this.ctx.state === "running") {
      this.startVoice(effect);
    } else if (name === "wing" && firstFlap) {
      // Allow one brief wait for first-input decode/resume. Never queue the run's other sounds.
      this.firstWingUntil = performance.now() + 160;
    }
  }

  flushFirstWing() {
    if (!this.firstWingUntil || this.muted || this.ctx.state !== "running") return;
    const effect = this.effects.get("wing");
    if (!effect.buffer) return;
    const inTime = performance.now() <= this.firstWingUntil;
    this.firstWingUntil = 0;
    if (inTime) this.startVoice(effect);
  }

  startVoice(effect) {
    if (effect.active.size >= effect.voices) {
      effect.active.values().next().value.stop();
    }
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = effect.buffer;
    gain.gain.value = effect.volume;
    source.connect(gain);
    gain.connect(this.output);

    const release = () => {
      source.onended = null;
      source.disconnect();
      gain.disconnect();
      effect.active.delete(voice);
    };
    const voice = {
      stop() {
        try { source.stop(); } catch { /* The device may already have stopped. */ }
        release();
      },
    };
    source.onended = release;
    effect.active.add(voice);
    try {
      source.start();
    } catch {
      release();
    }
  }

  stopAll() {
    this.firstWingUntil = 0;
    for (const { active } of this.effects.values()) {
      for (const voice of active) voice.stop();
    }
  }
}
