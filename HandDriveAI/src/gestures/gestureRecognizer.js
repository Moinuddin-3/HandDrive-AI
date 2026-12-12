const SIDES = ["Left", "Right"];

// For each of the four long fingers: the tip point and the base-knuckle point.
const FINGER_DEFS = [
  { name: "index", tip: 8, mcp: 5 },
  { name: "middle", tip: 12, mcp: 9 },
  { name: "ring", tip: 16, mcp: 13 },
  { name: "pinky", tip: 20, mcp: 17 },
];

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function clamp01(v) {
  return Math.min(Math.max(v, 0), 1);
}

// Turns ON above onAbove, OFF below offBelow, otherwise keeps its old value.
function hysteresis(previous, value, onAbove, offBelow) {
  if (value > onAbove) return true;
  if (value < offBelow) return false;
  return previous;
}

// A value that only changes after the new value has lasted holdMs.
class StableValue {
  constructor(holdMs) {
    this.holdMs = holdMs;
    this.value = null;
    this.candidate = null;
    this.since = 0;
  }
  update(raw, nowMs) {
    if (this.value === null) {
      this.value = raw;
      this.candidate = raw;
      this.since = nowMs;
      return raw;
    }
    if (raw !== this.candidate) {
      this.candidate = raw;
      this.since = nowMs;
    }
    if (raw !== this.value && nowMs - this.since >= this.holdMs) {
      this.value = raw;
    }
    return this.value;
  }
}

class HandMemory {
  constructor(stableMs) {
    this.stableMs = stableMs;
    this.reset();
  }
  reset() {
    this.fingers = { thumb: false, index: false, middle: false, ring: false, pinky: false };
    this.pinch = false;
    this.count = new StableValue(this.stableMs);
    this.pose = new StableValue(this.stableMs);
    this.last = null;
  }
}

export class GestureRecognizer {
  constructor(gestureConfig) {
    this.cfg = gestureConfig;
    this.aspect = 16 / 9; // camera width / height
    this.memory = {
      Left: new HandMemory(gestureConfig.stableMs),
      Right: new HandMemory(gestureConfig.stableMs),
    };
  }

  setAspect(aspect) {
    this.aspect = aspect;
  }

  reset() {
    for (const side of SIDES) this.memory[side].reset();
  }

  // Adds a "gesture" to each tracked hand in the state from HandManager.
  update(state, nowMs) {
    const gestures = { left: null, right: null };

    for (const side of SIDES) {
      const hand = side === "Left" ? state.left : state.right;
      const memory = this.memory[side];

      if (!hand) {
        memory.reset(); // hand is gone: forget its gesture
        continue;
      }
      if (hand.status === "tracking") {
        memory.last = this.analyse(memory, hand.landmarks, nowMs);
      }
      // If the hand is only "holding", we keep showing the last known gesture.
      if (memory.last) {
        hand.gesture = memory.last;
        gestures[side.toLowerCase()] = memory.last;
      }
    }

    state.gestures = gestures;
    return state;
  }

  analyse(memory, landmarks, nowMs) {
    const cfg = this.cfg;

    // Fix the stretched camera shape so distances are correct in all directions.
    const P = landmarks.map((p) => ({ x: p.x * this.aspect, y: p.y, z: p.z * this.aspect }));

    // 1) Which fingers are straight?
    const ratios = {};
    for (const f of FINGER_DEFS) {
      const ratio = dist(P[0], P[f.tip]) / (dist(P[0], P[f.mcp]) || 1e-6);
      ratios[f.name] = ratio;
      memory.fingers[f.name] = hysteresis(
        memory.fingers[f.name],
        ratio,
        cfg.finger.extendedAbove,
        cfg.finger.curledBelow
      );
    }

    // Thumb: how far is the thumb tip from the base of the little finger?
    const thumbRatio = dist(P[4], P[17]) / (dist(P[5], P[17]) || 1e-6);
    memory.fingers.thumb = hysteresis(
      memory.fingers.thumb,
      thumbRatio,
      cfg.thumb.extendedAbove,
      cfg.thumb.curledBelow
    );

    // 2) Pinch: thumb tip close to index tip (compared to the size of the hand).
    const palmLength = dist(P[0], P[9]) || 1e-6;
    const pinchRatio = dist(P[4], P[8]) / palmLength;
    // In a closed fist the tips can also be close, so the index must not be fully curled.
    const indexOpenEnough = ratios.index > cfg.pinch.minIndexRatio;
    if (!indexOpenEnough) memory.pinch = false;
    else if (pinchRatio < cfg.pinch.onBelow) memory.pinch = true;
    else if (pinchRatio > cfg.pinch.offAbove) memory.pinch = false;

    const pinchStrength = indexOpenEnough
      ? clamp01((cfg.pinch.openRatio - pinchRatio) / (cfg.pinch.openRatio - cfg.pinch.closedRatio))
      : 0;

    // 3) Combine into a pose
    const longFingers = ["index", "middle", "ring", "pinky"].filter((n) => memory.fingers[n]).length;
    const rawCount = longFingers + (memory.fingers.thumb ? 1 : 0);

    let rawPose;
    if (memory.pinch) rawPose = "Pinch";
    else if (longFingers === 0) rawPose = "Fist";
    else if (longFingers === 4) rawPose = "Open palm";
    else rawPose = "Partial";

    // 4) Make them stable (no flicker)
    const fingerCount = memory.count.update(rawCount, nowMs);
    const pose = memory.pose.update(rawPose, nowMs);

    let text;
    if (pose === "Partial") text = `${fingerCount} finger${fingerCount === 1 ? "" : "s"}`;
    else text = pose;

    return {
      fingers: { ...memory.fingers },
      fingerCount, // 0 to 5 (stable)
      pose, // "Fist" | "Open palm" | "Pinch" | "Partial"
      isFist: pose === "Fist",
      isOpenPalm: pose === "Open palm",
      isPinch: pose === "Pinch",
      pinchStrength, // 0 to 1 (smooth, for turbo later)
      text,
      debug: { ...ratios, thumb: thumbRatio, pinch: pinchRatio },
    };
  }
}
