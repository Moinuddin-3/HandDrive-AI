import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wasmSource = resolve(root, "node_modules/@mediapipe/tasks-vision/wasm");
const wasmTarget = resolve(root, "public/mediapipe/wasm");
const modelTarget = resolve(root, "public/models/hand_landmarker.task");
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

// 1) Copy the MediaPipe engine (WASM files)
if (existsSync(wasmSource)) {
  mkdirSync(wasmTarget, { recursive: true });
  cpSync(wasmSource, wasmTarget, { recursive: true });
  console.log("[setup] MediaPipe engine copied to public/mediapipe/wasm");
} else {
  console.warn("[setup] MediaPipe engine not found. Run: npm install");
}

// 2) Download the hand model once
if (existsSync(modelTarget)) {
  console.log("[setup] Hand model already downloaded.");
} else {
  try {
    console.log("[setup] Downloading hand model (about 8 MB)...");
    const response = await fetch(MODEL_URL);
    if (!response.ok) throw new Error("HTTP " + response.status);
    mkdirSync(dirname(modelTarget), { recursive: true });
    writeFileSync(modelTarget, Buffer.from(await response.arrayBuffer()));
    console.log("[setup] Hand model saved to public/models/");
  } catch (error) {
    console.warn("[setup] Could not download the model:", error.message);
    console.warn("[setup] The app will use the online copy instead. Run 'npm run setup' later to retry.");
  }
}
