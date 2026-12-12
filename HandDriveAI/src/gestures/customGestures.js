// Teach the game your OWN gesture (for example a "horn" gesture).
// How it works: while you hold the pose, we record ~40 snapshots of the hand shape.
// Later, if your hand looks close enough to one of those snapshots, the gesture is on.
// (This is a small k-nearest-neighbour classifier, running in your browser.)

export const CUSTOM_ACTIONS = { horn: "Horn", lights: "Headlights toggle" };

// Hand shape that ignores where the hand is and how big it looks
export function featureVector(landmarks) {
  const w = landmarks[0];
  const palm = Math.hypot(landmarks[9].x - w.x, landmarks[9].y - w.y, (landmarks[9].z - w.z) * 1) || 1e-6;
  const v = new Array(63);
  for (let i = 0; i < 21; i++) {
    v[i * 3] = (landmarks[i].x - w.x) / palm;
    v[i * 3 + 1] = (landmarks[i].y - w.y) / palm;
    v[i * 3 + 2] = (landmarks[i].z - w.z) / palm;
  }
  return v;
}

export function distance(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}

export class CustomGestures {
  constructor(storageKey = "handdrive.custom.v1", cfg = {}) {
    this.key = storageKey;
    this.cfg = { prepSec: 3, collectSec: 2.5, maxSamples: 40, minSamples: 20, ...cfg };
    this.models = this.load(); // { action: { side, samples:[[63]], threshold } }
    this.teaching = null; // { action, phase, start, side, samples }
    this.streak = {};
    this.message = "";
    this.progress = 0;
  }

  load() {
    try {
      const raw = localStorage.getItem(this.key);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }
  save() {
    try { localStorage.setItem(this.key, JSON.stringify(this.models)); } catch (e) { /* ignore */ }
  }
  has(action) { return !!this.models[action]; }
  forget(action) { delete this.models[action]; this.save(); }

  startTeaching(action, nowMs) {
    this.teaching = { action, phase: "prep", start: nowMs, side: null, samples: [] };
    this.message = `Teaching "${CUSTOM_ACTIONS[action]}": get your hand into the pose...`;
  }
  cancel() { this.teaching = null; this.message = "Cancelled."; this.progress = 0; }

  // hands = { left, right } hand objects (with .landmarks, .status). Returns { horn, lights } booleans.
  update(hands, nowMs) {
    if (this.teaching) this.teachStep(hands, nowMs);
    const result = {};
    for (const [action, model] of Object.entries(this.models)) {
      const hand = hands[model.side];
      let active = false;
      if (hand && hand.status === "tracking" && !this.teaching) {
        const v = featureVector(hand.landmarks);
        let best = Infinity;
        for (const s of model.samples) best = Math.min(best, distance(v, s));
        active = best < model.threshold;
      }
      this.streak[action] = active ? (this.streak[action] || 0) + 1 : 0;
      result[action] = this.streak[action] >= 3; // must look right for 3 frames in a row
    }
    return result;
  }

  teachStep(hands, nowMs) {
    const t = this.teaching;
    const sec = (nowMs - t.start) / 1000;
    if (t.phase === "prep") {
      this.progress = Math.min(1, sec / this.cfg.prepSec);
      this.message = `Hold your gesture... starting in ${Math.max(1, Math.ceil(this.cfg.prepSec - sec))}`;
      if (sec >= this.cfg.prepSec) { t.phase = "collect"; t.start = nowMs; }
      return;
    }
    // collect
    this.progress = Math.min(1, sec / this.cfg.collectSec);
    this.message = "Recording... keep the pose, move it a little";
    const hand = hands.right && hands.right.status === "tracking" ? hands.right : hands.left && hands.left.status === "tracking" ? hands.left : null;
    if (hand) {
      if (!t.side) t.side = hand === hands.right ? "right" : "left";
      if ((t.side === "right" ? hands.right : hands.left) === hand) t.samples.push(featureVector(hand.landmarks));
    }
    if (sec >= this.cfg.collectSec) this.finishTeaching();
  }

  finishTeaching() {
    const t = this.teaching;
    this.teaching = null;
    this.progress = 0;
    if (t.samples.length < this.cfg.minSamples || !t.side) {
      this.message = "I did not see your hand well enough. Try again in better light.";
      return;
    }
    // keep an even spread of samples
    const step = Math.max(1, Math.floor(t.samples.length / this.cfg.maxSamples));
    const samples = t.samples.filter((_, i) => i % step === 0).slice(0, this.cfg.maxSamples);
    // threshold: a bit more than typical distance between your own samples
    let sum = 0;
    for (let i = 0; i < samples.length; i++) {
      let nn = Infinity;
      for (let j = 0; j < samples.length; j++) if (i !== j) nn = Math.min(nn, distance(samples[i], samples[j]));
      sum += nn;
    }
    const mean = sum / samples.length;
    const threshold = Math.min(0.35, Math.max(0.1, mean * 3.5));
    this.models[t.action] = { side: t.side, samples, threshold };
    this.save();
    this.message = `Learned "${CUSTOM_ACTIONS[t.action]}" with your ${t.side} hand.`;
  }
}
