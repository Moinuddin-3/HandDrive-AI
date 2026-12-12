// ---------- where the MediaPipe files come from ----------
// Works on localhost, GitHub Pages sub-folders and any other host.
const baseUrl = typeof document !== "undefined" ? document.baseURI : "http://localhost/";
const asset = (path) => new URL(path, baseUrl).href;

// "lite" build (npm run build:lite) does not ship the big MediaPipe files.
// It loads them from the internet instead.
const LITE = import.meta.env?.MODE === "lite";

const MEDIAPIPE_VERSION = "1.2.3"; // must match package.json
const CDN_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const ONLINE_MODEL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export const CONFIG = {
  camera: {
    width: 1280,
    height: 720,
    frameRate: 30,
    // "Performance mode" (checkbox in the app) uses this smaller picture
    lowRes: { width: 640, height: 360, frameRate: 30 },
  },

  // Show a hint when the speed is too low for this long
  performance: { lowFpsThreshold: 18, lowFpsSeconds: 4 },

  // Show the camera like a mirror (can also be toggled in the app)
  mirrorView: true,

  // Fixes MediaPipe's reversed Left/Right labels (used when only one hand is seen).
  swapHandedness: true,

  mediapipe: {
    wasmPaths: LITE ? [CDN_WASM] : [asset("mediapipe/wasm"), CDN_WASM],
    modelPaths: LITE ? [ONLINE_MODEL] : [asset("models/hand_landmarker.task"), ONLINE_MODEL],
    delegates: ["GPU", "CPU"],

    numHands: 2,
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.6,
    minTrackingConfidence: 0.6,
  },

  // Stage 3: stable tracking
  tracking: {
    smoothing: {
      enabled: true,
      minCutoff: 1.2, // lower = smoother when still (but laggier)
      beta: 8, // higher = faster response when moving
      dCutoff: 1.0,
    },
    holdMs: 300, // keep a vanished hand's last position this long
    stickyDistance: 0.2, // how close (0-1) a lone hand must be to stay in its slot
  },

  // Stage 5: gesture recognition
  gestures: {
    finger: { extendedAbove: 1.5, curledBelow: 1.3 },
    thumb: { extendedAbove: 1.4, curledBelow: 1.2 },
    pinch: {
      onBelow: 0.25,
      offAbove: 0.4,
      closedRatio: 0.15,
      openRatio: 0.7,
      minIndexRatio: 1.1,
    },
    stableMs: 100,
  },

  // Stage 6: virtual steering wheel
  steering: {
    minSeparation: 0.25, // hands must be at least this far apart (1.0 = full picture height)
    deadzone: 0.06, // ignore the first 6% of turning
    expo: 0.3, // 0 = linear, higher = gentler near the centre
    releaseSeconds: 0.25, // how fast steering returns to 0 when hands leave the wheel
    angleSmoothing: { minCutoff: 2.0, beta: 0.03, dCutoff: 1.0 },
    // Used until you calibrate (degrees; right turn = positive)
    defaultProfile: { centerDeg: 0, maxLeftDeg: 45, maxRightDeg: 45 },
    storageKey: "handdrive.steering.v1",
    calibration: {
      prepSec: 2, // get-ready time for each step
      holdSec: 2.5, // hold-still time for each step
      minTurnDeg: 15, // the left/right turn must be at least this big
      minSamples: 15, // minimum good camera frames needed in a step
    },
  },
};
