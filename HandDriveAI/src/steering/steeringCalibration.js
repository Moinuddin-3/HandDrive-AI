const STEPS = [
  { id: "center", text: "Hold both hands like on a steering wheel, wheel STRAIGHT" },
  { id: "left", text: "Turn the wheel all the way LEFT" },
  { id: "right", text: "Turn the wheel all the way RIGHT" },
];

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function clamp(v, min, max) {
  return Math.min(Math.max(v, min), max);
}

export class SteeringCalibration {
  constructor(steeringConfig) {
    this.cfg = steeringConfig;
    const saved = this.load();
    this.profile = saved || { ...steeringConfig.defaultProfile };
    this.calibrated = !!saved;

    this.running = false;
    this.stepIndex = 0;
    this.phase = "idle"; // "idle" | "prep" | "hold" | "done"
    this.phaseStart = 0;
    this.samples = [];
    this.values = {};
    this.notice = "";
    this.title = "";
    this.sub = "";
    this.message = "";
    this.progress = 0;
  }

  // ----- saving in the browser -----
  load() {
    try {
      const text = localStorage.getItem(this.cfg.storageKey);
      if (!text) return null;
      const p = JSON.parse(text);
      if ([p.centerDeg, p.maxLeftDeg, p.maxRightDeg].every((v) => typeof v === "number" && isFinite(v))) {
        return { centerDeg: p.centerDeg, maxLeftDeg: p.maxLeftDeg, maxRightDeg: p.maxRightDeg };
      }
    } catch (e) {
      console.warn("Could not read saved calibration", e);
    }
    return null;
  }

  save() {
    try {
      localStorage.setItem(this.cfg.storageKey, JSON.stringify(this.profile));
    } catch (e) {
      console.warn("Could not save calibration", e);
    }
  }

  getProfile() {
    return this.profile;
  }

  get status() {
    return {
      running: this.running,
      phase: this.phase,
      title: this.title,
      sub: this.sub,
      message: this.message,
      progress: this.progress,
      calibrated: this.calibrated,
    };
  }

  // ----- control -----
  start(nowMs) {
    this.running = true;
    this.stepIndex = 0;
    this.values = {};
    this.notice = "";
    this.beginPhase("prep", nowMs);
  }

  cancel() {
    this.running = false;
    this.phase = "idle";
    this.progress = 0;
    this.title = "";
    this.sub = "";
    this.message = "Calibration cancelled.";
  }

  reset() {
    this.running = false;
    this.phase = "idle";
    this.progress = 0;
    this.title = "";
    this.sub = "";
    this.profile = { ...this.cfg.defaultProfile };
    this.calibrated = false;
    try {
      localStorage.removeItem(this.cfg.storageKey);
    } catch (e) {
      console.warn(e);
    }
    this.message = "Calibration reset to defaults.";
  }

  beginPhase(phase, nowMs) {
    this.phase = phase;
    this.phaseStart = nowMs;
    this.samples = [];
  }

  // Call every frame with the current (smoothed) wheel angle.
  update(angle, valid, nowMs) {
    if (!this.running) return;

    const c = this.cfg.calibration;
    const step = STEPS[this.stepIndex];
    const t = (nowMs - this.phaseStart) / 1000;
    const prefix = `${this.notice ? this.notice + " " : ""}Step ${this.stepIndex + 1} of ${STEPS.length}: ${step.text}.`;
    this.title = step.text;

    if (this.phase === "prep") {
      this.progress = Math.min(t / c.prepSec, 1);
      this.sub = `Get ready... ${Math.max(1, Math.ceil(c.prepSec - t))}`;
      this.message = `${prefix} ${this.sub}`;
      if (t >= c.prepSec) this.beginPhase("hold", nowMs);
      return;
    }

    // "hold" phase: collect angle samples
    this.progress = Math.min(t / c.holdSec, 1);
    this.sub = "Hold still!";
    this.message = `${prefix} ${this.sub}`;
    if (valid && angle !== null && t > 0.5) this.samples.push(angle);
    if (t >= c.holdSec) this.finishStep(step, nowMs);
  }

  finishStep(step, nowMs) {
    const c = this.cfg.calibration;

    if (this.samples.length < c.minSamples) {
      this.notice = "Your hands were not seen well, try this step again.";
      this.beginPhase("prep", nowMs);
      return;
    }

    const value = median(this.samples);

    if (step.id === "left" && this.values.center - value < c.minTurnDeg) {
      this.notice = "Turn the wheel further to the left.";
      this.beginPhase("prep", nowMs);
      return;
    }
    if (step.id === "right" && value - this.values.center < c.minTurnDeg) {
      this.notice = "Turn the wheel further to the right.";
      this.beginPhase("prep", nowMs);
      return;
    }

    this.values[step.id] = value;
    this.notice = "";

    if (this.stepIndex < STEPS.length - 1) {
      this.stepIndex++;
      this.beginPhase("prep", nowMs);
    } else {
      this.complete();
    }
  }

  complete() {
    const c = this.cfg.calibration;
    const v = this.values;
    this.profile = {
      centerDeg: v.center,
      maxLeftDeg: clamp(v.center - v.left, c.minTurnDeg, 120),
      maxRightDeg: clamp(v.right - v.center, c.minTurnDeg, 120),
    };
    this.save();
    this.calibrated = true;
    this.running = false;
    this.phase = "done";
    this.progress = 1;
    this.title = "";
    this.sub = "";
    this.message = "Steering calibrated and saved.";
  }
}
