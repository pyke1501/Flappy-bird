class SoundEngine {
  constructor() {
    this.ctx = null;
    this.output = null;
    this.buffers = new Map();
    this.muted = false;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.output) this.output.gain.value = muted ? 0 : 1;
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  async _play(name, volume, delay = 0) {
    if (this.muted) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.output = this.ctx.createGain();
        this.output.connect(this.ctx.destination);
      }

      const ctx = this.ctx;
      const ready = ctx.state === "suspended" || ctx.state === "interrupted"
        ? ctx.resume()
        : Promise.resolve();
      if (!this.buffers.has(name)) {
        // Inline sample data also works when Electron opens the game via file://.
        const bytes = Uint8Array.from(atob(SOUND_SAMPLES[name]), (char) => char.charCodeAt(0));
        const decoded = ctx.decodeAudioData(bytes.buffer).catch((error) => {
          this.buffers.delete(name);
          throw error;
        });
        this.buffers.set(name, decoded);
      }

      const [buffer] = await Promise.all([this.buffers.get(name), ready]);
      if (this.muted) return;

      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      gain.gain.value = volume;
      source.connect(gain);
      gain.connect(this.output);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start(ctx.currentTime + delay);
    } catch {
      // Keep input and gameplay responsive when the browser blocks audio.
    }
  }

  playFlap() {
    return this._play("flap", 0.38);
  }

  playScore() {
    return this._play("score", 0.48);
  }

  playHit() {
    return this._play("hit", 0.58);
  }

  playDie() {
    return this._play("die", 0.32, 0.07);
  }

  playSwoosh() {
    return this._play("swoosh", 0.3);
  }
}
