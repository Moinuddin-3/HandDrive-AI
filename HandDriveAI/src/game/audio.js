// Simple synthesized sounds (no audio files needed).
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.horn = null;
    this.lastTick = 0;
  }

  // must be called from a click (browsers block sound until you interact)
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);

    this.engine = this.ctx.createOscillator();
    this.engine.type = "sawtooth";
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.value = 400;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engine.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
    this.engine.start();

    const len = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  update(speed, throttle, turbo, hornOn) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + Math.abs(speed) * 2.6 + throttle * 45 + (turbo ? 25 : 0);
    this.engine.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(280 + throttle * 700 + Math.abs(speed) * 8, t, 0.1);
    this.engineGain.gain.setTargetAtTime(0.05 + throttle * 0.08 + (turbo ? 0.04 : 0), t, 0.1);
    this.setHorn(hornOn);
  }

  setHorn(on) {
    if (!this.ctx) return;
    if (on && !this.horn) {
      const g = this.ctx.createGain();
      g.gain.value = 0.12;
      const a = this.ctx.createOscillator(), b = this.ctx.createOscillator();
      a.type = b.type = "square";
      a.frequency.value = 392; b.frequency.value = 494;
      a.connect(g); b.connect(g); g.connect(this.master);
      a.start(); b.start();
      this.horn = { a, b, g };
    } else if (!on && this.horn) {
      this.horn.a.stop(); this.horn.b.stop();
      this.horn = null;
    }
  }

  noise(duration, freq, gain) {
    if (!this.ctx) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    src.connect(f).connect(g).connect(this.master);
    src.start();
    src.stop(this.ctx.currentTime + duration);
  }
  crash(speed) { this.noise(0.5, 600 + speed * 10, Math.min(0.9, 0.3 + speed / 40)); }
  whoosh() { this.noise(0.9, 1800, 0.35); }

  beep(freq = 880, dur = 0.08, gain = 0.08) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    o.connect(g).connect(this.master);
    o.start();
    o.stop(this.ctx.currentTime + dur);
  }
  tick(now) {
    if (now - this.lastTick > 0.4) { this.beep(1400, 0.03, 0.04); this.lastTick = now; }
  }
}
