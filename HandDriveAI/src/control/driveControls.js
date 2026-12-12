// STAGE 7: turns hand gestures into driving controls.
//
//   Both hands ........ steering wheel (from Stage 6)
//   RIGHT hand fingers . throttle: 0 fingers (fist) = 0%, 1 = 20% ... 5 = 100%
//   RIGHT hand pinch ... TURBO (uses the boost meter)
//   LEFT hand fist ..... BRAKE
//   LEFT hand pinch .... headlights on/off
//   LEFT 1 finger ...... left indicator (hold 0.8 s)      LEFT 2 fingers .. right indicator
//   LEFT 3 fingers ..... drive / reverse (hold 1 s, only when almost stopped)
//   BOTH hands pinch ... pause menu (hold 1.2 s)
//   Taught gesture ..... horn / lights (see customGestures.js)
//
// Keep your LEFT hand open (relaxed) while driving: a fist means "brake".

export const THROTTLE_BY_FINGERS = [0, 0.2, 0.4, 0.6, 0.8, 1.0];

export const DEFAULT_CONTROL_CONFIG = {
  throttleUp: 2.2, // per second
  throttleDown: 4.0,
  brakeUp: 6.0,
  brakeDown: 5.0,
  turboDrain: 0.28, // boost meter per second while turbo is on
  turboRecharge: 0.12,
  turboRechargeDelay: 1.0,
  turboRestartLevel: 0.25,
  indicatorHoldMs: 800,
  gearHoldMs: 1000,
  lightsHoldMs: 250,
  pauseHoldMs: 1200,
  extraGestures: true,
};

// Fires ONCE when the condition has been true for holdMs; re-arms when it becomes false.
export class HoldTrigger {
  constructor(holdMs) {
    this.holdMs = holdMs;
    this.since = null;
    this.fired = false;
  }
  update(active, nowMs) {
    if (!active) {
      this.since = null;
      this.fired = false;
      return false;
    }
    if (this.since === null) this.since = nowMs;
    if (!this.fired && nowMs - this.since >= this.holdMs) {
      this.fired = true;
      return true;
    }
    return false;
  }
  // 0..1 progress, useful for showing a ring on screen
  get progress() {
    return this.since === null || this.fired ? 0 : 0;
  }
}

const approach = (value, target, up, down, dt) =>
  target > value ? Math.min(target, value + up * dt) : Math.max(target, value - down * dt);

export class DriveControls {
  constructor(config = {}) {
    this.cfg = { ...DEFAULT_CONTROL_CONFIG, ...config };
    const c = this.cfg;
    this.throttle = 0;
    this.brake = 0;
    this.steer = 0;
    this.turbo = 1; // boost meter, 0..1
    this.turboOn = false;
    this.turboLocked = false;
    this.sinceTurbo = 99;
    this.lights = false;
    this.indicator = 0; // -1 left, 0 off, +1 right
    this.gear = "D";
    this.horn = false;
    this.triggers = {
      lights: new HoldTrigger(c.lightsHoldMs),
      customLights: new HoldTrigger(120),
      left: new HoldTrigger(c.indicatorHoldMs),
      right: new HoldTrigger(c.indicatorHoldMs),
      gear: new HoldTrigger(c.gearHoldMs),
      pause: new HoldTrigger(c.pauseHoldMs),
    };
  }

  // vision = hand state from HandManager (+ gestures, + wheel)
  // extra  = { speed (m/s), custom: {horn, lights}, keyboard: {...} | null }
  update(dt, vision, nowMs, extra = {}) {
    const c = this.cfg;
    const events = [];
    const kb = extra.keyboard && extra.keyboard.enabled ? extra.keyboard : null;
    const g = (vision && vision.gestures) || { left: null, right: null };
    const right = g.right;
    const left = g.left;

    // ---- steering ----
    let steerTarget = vision && vision.wheel ? vision.wheel.steer : 0;
    if (kb) steerTarget = kb.steer;
    this.steer = kb ? approach(this.steer, steerTarget, 3.5, 3.5, dt) : steerTarget; // wheel is already smoothed

    // ---- throttle (right hand fingers) and turbo (right pinch) ----
    let throttleTarget = 0;
    let wantTurbo = false;
    if (right) {
      if (right.isPinch) {
        wantTurbo = true;
        throttleTarget = 1;
      } else {
        throttleTarget = THROTTLE_BY_FINGERS[Math.min(5, Math.max(0, right.fingerCount))];
      }
    }
    if (kb) {
      throttleTarget = kb.throttle ? 1 : 0;
      wantTurbo = !!kb.turbo;
    }

    // ---- brake (left fist) ----
    let brakeTarget = left && left.isFist ? 1 : 0;
    if (kb && kb.brake) brakeTarget = 1;
    if (brakeTarget > 0.3) throttleTarget = 0;

    this.throttle = approach(this.throttle, throttleTarget, c.throttleUp, c.throttleDown, dt);
    this.brake = approach(this.brake, brakeTarget, c.brakeUp, c.brakeDown, dt);

    // ---- turbo meter ----
    if (this.turboLocked && this.turbo >= c.turboRestartLevel) this.turboLocked = false;
    this.turboOn = wantTurbo && !this.turboLocked && this.turbo > 0.02 && this.throttle > 0.3 && this.brake < 0.2;
    if (this.turboOn) {
      this.turbo = Math.max(0, this.turbo - c.turboDrain * dt);
      this.sinceTurbo = 0;
      if (this.turbo <= 0.02) {
        this.turboLocked = true;
        this.turboOn = false;
        events.push("Turbo empty");
      }
    } else {
      this.sinceTurbo += dt;
      if (this.sinceTurbo > c.turboRechargeDelay) this.turbo = Math.min(1, this.turbo + c.turboRecharge * dt);
    }

    // ---- extra gestures (left hand etc.) ----
    let pause = false;
    if (c.extraGestures || kb) {
      const T = this.triggers;
      const custom = extra.custom || {};
      const leftTracked = !!left;

      if (T.lights.update(leftTracked && left.isPinch, nowMs) || T.customLights.update(!!custom.lights, nowMs)) {
        this.lights = !this.lights;
        events.push(this.lights ? "Headlights ON" : "Headlights OFF");
      }
      if (T.left.update(leftTracked && left.pose === "Partial" && left.fingerCount === 1, nowMs)) {
        this.indicator = this.indicator === -1 ? 0 : -1;
        events.push(this.indicator === -1 ? "Left indicator" : "Indicator off");
      }
      if (T.right.update(leftTracked && left.pose === "Partial" && left.fingerCount === 2, nowMs)) {
        this.indicator = this.indicator === 1 ? 0 : 1;
        events.push(this.indicator === 1 ? "Right indicator" : "Indicator off");
      }
      if (T.gear.update(leftTracked && left.pose === "Partial" && left.fingerCount === 3, nowMs)) {
        if (Math.abs(extra.speed || 0) < 3) {
          this.gear = this.gear === "D" ? "R" : "D";
          events.push(this.gear === "D" ? "Gear: Drive" : "Gear: Reverse");
        } else {
          events.push("Stop first to change gear");
        }
      }
      pause = T.pause.update(!!(left && right && left.isPinch && right.isPinch), nowMs);
    }

    // keyboard one-shot toggles (test mode)
    if (kb && kb.pressed) {
      for (const key of kb.pressed) {
        if (key === "lights") { this.lights = !this.lights; events.push(this.lights ? "Headlights ON" : "Headlights OFF"); }
        if (key === "indLeft") { this.indicator = this.indicator === -1 ? 0 : -1; events.push("Left indicator"); }
        if (key === "indRight") { this.indicator = this.indicator === 1 ? 0 : 1; events.push("Right indicator"); }
        if (key === "gear" && Math.abs(extra.speed || 0) < 3) { this.gear = this.gear === "D" ? "R" : "D"; events.push("Gear: " + (this.gear === "D" ? "Drive" : "Reverse")); }
        if (key === "pause") pause = true;
      }
    }

    // indicators turn off by themselves after a big steering turn is finished
    if (this.indicator !== 0 && Math.abs(this.steer) < 0.05) {
      this._indQuiet = (this._indQuiet || 0) + dt;
    } else if (this.indicator !== 0 && Math.abs(this.steer) > 0.5) {
      this._indQuiet = 0;
      this._turned = true;
    }
    if (this.indicator !== 0 && this._turned && (this._indQuiet || 0) > 2) {
      this.indicator = 0;
      this._turned = false;
    }

    this.horn = !!(extra.custom && extra.custom.horn) || !!(kb && kb.horn);

    const controls = {
      steer: this.steer,
      throttle: this.throttle,
      brake: this.brake,
      turbo: this.turboOn,
      turboMeter: this.turbo,
      gear: this.gear,
      lights: this.lights,
      indicator: this.indicator,
      horn: this.horn,
      pause,
      events,
    };
    return controls;
  }

  reset() {
    this.throttle = 0;
    this.brake = 0;
    this.steer = 0;
    this.turboOn = false;
  }
}

// ---------- optional keyboard test mode (OFF by default; for testing without a camera) ----------
export class KeyboardInput {
  constructor(target = window) {
    this.enabled = false;
    this.keys = new Set();
    this.queue = [];
    this.steerValue = 0;
    target.addEventListener("keydown", (e) => {
      if (!this.enabled) return;
      if (e.repeat) return;
      this.keys.add(e.code);
      const once = { KeyL: "lights", KeyQ: "indLeft", KeyE: "indRight", KeyR: "gear", Escape: "pause", KeyP: "pause" }[e.code];
      if (once) this.queue.push(once);
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    });
    target.addEventListener("keyup", (e) => this.keys.delete(e.code));
  }
  read() {
    const k = this.keys;
    const left = k.has("ArrowLeft") || k.has("KeyA");
    const right = k.has("ArrowRight") || k.has("KeyD");
    const pressed = this.queue;
    this.queue = [];
    return {
      enabled: this.enabled,
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      throttle: k.has("ArrowUp") || k.has("KeyW"),
      brake: k.has("ArrowDown") || k.has("KeyS") || k.has("Space"),
      turbo: k.has("ShiftLeft") || k.has("ShiftRight"),
      horn: k.has("KeyH"),
      pressed,
    };
  }
}
