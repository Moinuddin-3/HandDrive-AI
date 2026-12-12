import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

export async function createHandTracker(cfg) {
  let lastError = null;

  for (const wasmPath of cfg.wasmPaths) {
    let vision;
    try {
      vision = await FilesetResolver.forVisionTasks(wasmPath);
    } catch (error) {
      lastError = error;
      continue;
    }

    for (const modelPath of cfg.modelPaths) {
      for (const delegate of cfg.delegates) {
        try {
          const landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: modelPath, delegate },
            runningMode: "VIDEO",
            numHands: cfg.numHands,
            minHandDetectionConfidence: cfg.minHandDetectionConfidence,
            minHandPresenceConfidence: cfg.minHandPresenceConfidence,
            minTrackingConfidence: cfg.minTrackingConfidence,
          });
          const source = modelPath.includes("storage.googleapis.com") ? "online" : "local";
          return { landmarker, delegate, source };
        } catch (error) {
          console.warn(`Hand model attempt failed (${wasmPath} | ${modelPath} | ${delegate})`, error);
          lastError = error;
        }
      }
    }
  }

  throw new Error("Could not start hand tracking. " + (lastError ? lastError.message : ""));
}

// Turns MediaPipe's raw label into the label we show.
export function fixHandLabel(rawLabel, swap) {
  if (!rawLabel) return "Unknown";
  if (!swap) return rawLabel;
  return rawLabel === "Left" ? "Right" : "Left";
}
