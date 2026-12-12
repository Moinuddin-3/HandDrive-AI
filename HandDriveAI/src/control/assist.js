// STAGE 11: AI driving assistance.
//  1. Tracking-confidence assist: if the camera loses your hands, the car slows down safely.
//  2. Lane-keeping assist (pure-pursuit steering toward the nearest lane centre).
//  3. Adaptive helper: if your steering is shaky, the assist gets stronger for a while.
// This is classic control + simple statistics, running in your browser.
import { ROAD, angleDiff } from "../game/road.js";
import { maxSteerAngle } from "../game/vehicle.js";

export const ASSIST_LEVELS = [
  { name: "Off", strength: 0 },
  { name: "Low", strength: 0.25 },
  { name: "Normal", strength: 0.5 },
  { name: "High", strength: 0.85 },
];

const WHEELBASE = 2.6;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Pure-pursuit: steer toward a point on the lane centre a little way ahead.
// Returns a steer value (-1..1, + = right) that would follow the lane.
export function laneKeepSteer(road, car, laneOffset) {
  const speed = Math.abs(car.speed);
  const look = clamp(speed * 0.9, 9, 45);
  const proj = road.project(car.pos.x, car.pos.z, car.roadIndex || 0);
  const target = road.sample(proj.s + look, laneOffset);
  const dx = target.x - car.pos.x;
  const dz = target.z - car.pos.z;
  const alpha = angleDiff(Math.atan2(dx, dz), car.heading); // + = target is to the left
  const dist = Math.max(4, Math.hypot(dx, dz));
  const delta = Math.atan((2 * WHEELBASE * Math.sin(alpha)) / dist); // wheel angle needed (+ = left)
  return clamp(-delta / maxSteerAngle(speed), -1, 1);
}

export function nearestLane(lateral) {
  let best = ROAD.laneOffsets[0];
  for (const o of ROAD.laneOffsets) if (Math.abs(o - lateral) < Math.abs(best - lateral)) best = o;
  return best;
}

export class DrivingAssist {
  constructor() {
    this.level = 2; // "Normal"
    this.confidence = 1;
    this.noHandsMs = 0;
    this.mode = "normal"; // "normal" | "limp" | "safe-stop" | "keyboard"
    this.jitter = 0;
    this.jitterBoost = 0;
    this.lastSteer = 0;
    this.lastSign = 0;
    this.crossings = []; // times of direction changes
    this.time = 0;
  }

  setLevel(i) {
    this.level = clamp(i, 0, ASSIST_LEVELS.length - 1);
  }

  // controls: from DriveControls. vision: { bothAvailable, left, right }. car: vehicle state (+ roadIndex)
  update(dt, controls, vision, car, road, opts = {}) {
    this.time += dt;
    const out = { ...controls };
    const env = { speedCap: 1000, powerMul: 1 };
    const keyboard = !!opts.keyboard;

    // ---- how well are the hands tracked? ----
    const scores = [];
    for (const h of [vision && vision.left, vision && vision.right]) if (h) scores.push(h.status === "holding" ? 0.4 : h.score);
    const handsSeen = scores.length;
    const raw = handsSeen === 2 ? Math.min(...scores) : handsSeen === 1 ? Math.min(0.5, scores[0]) : 0;
    this.confidence += (raw - this.confidence) * Math.min(1, dt * 4);
    this.noHandsMs = handsSeen === 0 ? this.noHandsMs + dt * 1000 : 0;

    // ---- choose a mode ----
    if (keyboard) this.mode = "keyboard";
    else if (this.noHandsMs > 1800 && Math.abs(car.speed) > 1.5) this.mode = "safe-stop";
    else if (this.noHandsMs > 400) this.mode = this.mode === "safe-stop" ? "safe-stop" : "limp";
    else if (handsSeen < 2 || this.confidence < 0.72) this.mode = "limp";
    else this.mode = "normal";
    if (this.mode === "safe-stop" && handsSeen === 2 && this.confidence > 0.72) this.mode = "normal";

    if (this.mode === "limp") {
      env.speedCap = 22; // about 80 km/h
      env.powerMul = 0.7;
      out.turbo = false;
    } else if (this.mode === "safe-stop") {
      env.speedCap = 12;
      out.turbo = false;
      out.throttle = 0;
      out.brake = Math.max(out.brake, 0.35); // gentle, steady braking
    }

    // ---- shaky steering detector (direction changes per second) ----
    const s = controls.steer;
    const sign = Math.abs(s - this.lastSteer) > 0.02 ? Math.sign(s - this.lastSteer) : this.lastSign;
    if (sign !== 0 && this.lastSign !== 0 && sign !== this.lastSign && Math.abs(s) > 0.08) this.crossings.push(this.time);
    this.lastSign = sign;
    this.lastSteer = s;
    this.crossings = this.crossings.filter((t) => this.time - t < 4);
    this.jitter = this.crossings.length / 4;
    const wantBoost = this.jitter > 1.8 ? 0.3 : 0;
    this.jitterBoost += (wantBoost - this.jitterBoost) * Math.min(1, dt * (wantBoost > this.jitterBoost ? 1.5 : 0.3));

    // ---- lane keeping ----
    let strength = ASSIST_LEVELS[this.level].strength + this.jitterBoost;
    if (this.mode === "limp") strength = Math.max(strength, 0.6);
    if (this.mode === "safe-stop") strength = 1;
    if (this.mode === "keyboard") strength = ASSIST_LEVELS[this.level].strength * 0.6;
    strength = clamp(strength, 0, 1);

    this.strengthNow = strength;
    if (strength > 0.01 && Math.abs(car.speed) > 2 && controls.gear === "D") {
      const proj = road.project(car.pos.x, car.pos.z, car.roadIndex || 0);
      const lane = nearestLane(proj.lateral);
      const assistSteer = laneKeepSteer(road, car, lane);
      // the stronger YOU steer, the less the assist interferes
      const w = strength * (1 - Math.min(1, Math.abs(controls.steer) / 0.5));
      out.steer = controls.steer * (1 - w) + assistSteer * w;
    }

    return { controls: out, env, info: { mode: this.mode, confidence: this.confidence, strength, jitter: this.jitter, level: ASSIST_LEVELS[this.level].name } };
  }
}
