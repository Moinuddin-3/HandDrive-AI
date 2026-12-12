import { LandmarkSmoother } from "./oneEuroFilter.js";
import { fixHandLabel } from "./handTracker.js";

const SIDES = ["Left", "Right"];

export function emptyHandState() {
  return { left: null, right: null, hands: [], bothTracking: false, bothAvailable: false };
}

export class HandManager {
  constructor(trackingConfig, swapHandedness) {
    this.cfg = trackingConfig;
    this.swap = swapHandedness;
    this.smoothingEnabled = trackingConfig.smoothing.enabled;
    this.slots = { Left: this.makeSlot("Left"), Right: this.makeSlot("Right") };
  }

  makeSlot(side) {
    return {
      side,
      status: "lost", // "tracking" | "holding" | "lost"
      landmarks: null, // smoothed points (what the game will use)
      raw: null, // original MediaPipe points (for comparison)
      score: 0,
      lastSeenMs: 0,
      wrist: null,
      smoother: new LandmarkSmoother(this.cfg.smoothing),
    };
  }

  setSmoothing(enabled) {
    this.smoothingEnabled = enabled;
    for (const side of SIDES) this.slots[side].smoother.reset();
  }

  reset() {
    for (const side of SIDES) {
      const slot = this.slots[side];
      slot.status = "lost";
      slot.landmarks = null;
      slot.raw = null;
      slot.wrist = null;
      slot.score = 0;
      slot.smoother.reset();
    }
  }

  // Call once per camera frame. Returns the stable hand state.
  update(result, nowMs) {
    const detections = result.landmarks.map((points, i) => {
      const top = result.handedness[i] && result.handedness[i][0];
      return {
        raw: points,
        score: top ? top.score : 0,
        label: fixHandLabel(top && top.categoryName, this.swap),
      };
    });

    const assignment = this.assign(detections);

    for (const side of SIDES) {
      const slot = this.slots[side];
      const detection = assignment[side];
      if (detection) this.onSeen(slot, detection, nowMs);
      else this.onMissing(slot, nowMs);
    }
    return this.snapshot(nowMs);
  }

  // Decide which detected hand belongs to Left or Right.
  assign(detections) {
    if (detections.length === 0) return {};

    // Two hands: use position. In the raw camera image the person's RIGHT hand
    // is on the left side (smaller x), so we never get two hands with the same label.
    if (detections.length >= 2) {
      const sorted = [...detections].sort((a, b) => a.raw[0].x - b.raw[0].x);
      return { Right: sorted[0], Left: sorted[1] };
    }

    // One hand: keep it in the slot whose last position is closest (continuity).
    const detection = detections[0];
    const wrist = detection.raw[0];
    let bestSide = null;
    let bestDistance = this.cfg.stickyDistance;
    for (const side of SIDES) {
      const slot = this.slots[side];
      if (slot.status === "lost" || !slot.wrist) continue;
      const distance = Math.hypot(wrist.x - slot.wrist.x, wrist.y - slot.wrist.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestSide = side;
      }
    }
    if (!bestSide) bestSide = SIDES.includes(detection.label) ? detection.label : "Right";
    return { [bestSide]: detection };
  }

  onSeen(slot, detection, nowMs) {
    if (slot.status === "lost") slot.smoother.reset(); // fresh start after a long absence

    slot.raw = detection.raw;
    slot.landmarks = this.smoothingEnabled
      ? slot.smoother.smooth(detection.raw, nowMs / 1000)
      : detection.raw;
    slot.score = detection.score;
    slot.status = "tracking";
    slot.lastSeenMs = nowMs;
    slot.wrist = { x: slot.landmarks[0].x, y: slot.landmarks[0].y };
  }

  onMissing(slot, nowMs) {
    if (slot.status === "lost") return;

    if (nowMs - slot.lastSeenMs <= this.cfg.holdMs) {
      slot.status = "holding"; // keep the last position for a moment
    } else {
      slot.status = "lost";
      slot.landmarks = null;
      slot.raw = null;
      slot.wrist = null;
      slot.score = 0;
      slot.smoother.reset();
    }
  }

  snapshot(nowMs) {
    const toState = (slot) =>
      slot.status === "lost"
        ? null
        : {
            side: slot.side,
            status: slot.status,
            landmarks: slot.landmarks,
            raw: slot.status === "tracking" ? slot.raw : null,
            score: slot.score,
            lostMs: slot.status === "holding" ? nowMs - slot.lastSeenMs : 0,
          };

    const left = toState(this.slots.Left);
    const right = toState(this.slots.Right);
    return {
      left,
      right,
      hands: [left, right].filter(Boolean),
      bothTracking: !!left && !!right && left.status === "tracking" && right.status === "tracking",
      bothAvailable: !!left && !!right,
    };
  }
}
