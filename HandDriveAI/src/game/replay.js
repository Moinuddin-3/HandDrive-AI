// Records your run (car position + hand controls, 20 times a second)
// and plays it back as a see-through "ghost" car with a moving wheel display.

const RATE = 20;

export class Recorder {
  constructor() {
    this.samples = [];
    this.recording = false;
    this.acc = 0;
    this.t = 0;
  }
  start() { this.samples = []; this.recording = true; this.acc = 0; this.t = 0; }
  stop() { this.recording = false; return this.samples.length; }
  // call every frame
  update(dt, car, controls) {
    if (!this.recording) return;
    this.t += dt;
    this.acc += dt;
    while (this.acc >= 1 / RATE) {
      this.acc -= 1 / RATE;
      this.samples.push([
        +car.pos.x.toFixed(2), +car.pos.z.toFixed(2), +car.heading.toFixed(3),
        +controls.steer.toFixed(2), +controls.throttle.toFixed(2), +controls.brake.toFixed(2), controls.turbo ? 1 : 0,
        +car.kmh.toFixed(0),
      ]);
    }
  }
  get seconds() { return this.samples.length / RATE; }
}

export class GhostPlayer {
  constructor() {
    this.samples = null;
    this.t = 0;
    this.playing = false;
  }
  load(samples) { this.samples = samples; }
  play() { if (this.samples && this.samples.length > 1) { this.t = 0; this.playing = true; } }
  stop() { this.playing = false; }
  // returns { x, z, heading, steer, throttle, brake, turbo, kmh } or null when finished
  update(dt) {
    if (!this.playing) return null;
    this.t += dt;
    const f = this.t * RATE;
    const i = Math.floor(f);
    if (i >= this.samples.length - 1) { this.playing = false; return null; }
    const a = this.samples[i], b = this.samples[i + 1], k = f - i;
    let dh = b[2] - a[2];
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    const lerp = (p, q) => p + (q - p) * k;
    return { x: lerp(a[0], b[0]), z: lerp(a[1], b[1]), heading: a[2] + dh * k, steer: lerp(a[3], b[3]), throttle: lerp(a[4], b[4]), brake: lerp(a[5], b[5]), turbo: a[6] === 1, kmh: lerp(a[7], b[7]) };
  }
}
