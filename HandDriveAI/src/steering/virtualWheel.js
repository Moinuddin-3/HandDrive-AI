import { OneEuro } from "../vision/oneEuroFilter.js";

const PALM_IDS = [0, 5, 9, 13, 17]; // wrist + knuckles = a stable palm centre

function palmCenter(landmarks) {
  let x = 0;
  let y = 0;
  for (const id of PALM_IDS) {
    x += landmarks[id].x;
    y += landmarks[id].y;
  }
  return { x: x / PALM_IDS.length, y: y / PALM_IDS.length };
}

// Dead zone near the centre + a gentler curve for small turns.
function shape(n, deadzone, expo) {
  const sign = Math.sign(n);
  let a = Math.abs(n);
  a = a <= deadzone ? 0 : (a - deadzone) / (1 - deadzone);
  a = Math.min(a, 1);
  a = (1 - expo) * a + expo * a * a * a;
  return sign * a;
}

export class VirtualWheel {
  constructor(steeringConfig) {
    this.cfg = steeringConfig;
    this.profile = { ...steeringConfig.defaultProfile };
    this.aspect = 16 / 9; // camera width / height
    const s = steeringConfig.angleSmoothing;
    this.filter = new OneEuro(s.minCutoff, s.beta, s.dCutoff);
    this.steer = 0;
    this.wasValid = false;
    this.lastMs = null;
  }

  setAspect(aspect) {
    this.aspect = aspect;
  }

  setProfile(profile) {
    this.profile = profile;
  }

  reset() {
    this.filter.reset();
    this.steer = 0;
    this.wasValid = false;
    this.lastMs = null;
  }

  // state = result of HandManager.update()
  update(state, nowMs) {
    const dt = this.lastMs === null ? 1 / 30 : Math.min((nowMs - this.lastMs) / 1000, 0.2);
    this.lastMs = nowMs;

    let valid = false;
    let reason = "";
    let rawAngle = 0;
    let separation = 0;
    let leftPos = null;
    let rightPos = null;

    if (!state.left || !state.right) {
      reason = "Show both hands";
    } else {
      leftPos = palmCenter(state.left.landmarks);
      rightPos = palmCenter(state.right.landmarks);

      // User's view: left hand on the left, right hand on the right.
      // In the raw camera image the user's right hand has the smaller x, so we flip.
      const dx = (leftPos.x - rightPos.x) * this.aspect;
      const dy = rightPos.y - leftPos.y; // right hand lower = positive = turn right
      separation = Math.hypot(dx, dy);

      if (dx <= 0) reason = "Hands crossed";
      else if (separation < this.cfg.minSeparation) reason = "Move hands further apart";
      else {
        valid = true;
        rawAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
      }
    }

    let angle = null;
    if (valid) {
      if (!this.wasValid) this.filter.reset(); // fresh start, no jump
      angle = this.filter.filter(rawAngle, nowMs / 1000);

      const p = this.profile;
      const relative = angle - p.centerDeg;
      const range = relative >= 0 ? p.maxRightDeg : p.maxLeftDeg;
      this.steer = shape(relative / range, this.cfg.deadzone, this.cfg.expo);
    } else {
      // Hands off the wheel: ease back to straight
      this.steer *= Math.exp(-dt / this.cfg.releaseSeconds);
      if (Math.abs(this.steer) < 0.01) this.steer = 0;
    }
    this.wasValid = valid;

    return {
      valid,
      reason,
      angleDeg: angle, // smoothed angle (null if invalid)
      relativeDeg: valid ? angle - this.profile.centerDeg : 0,
      steer: this.steer, // -1 (full left) to +1 (full right)
      separation,
      leftPos,
      rightPos,
    };
  }
}
