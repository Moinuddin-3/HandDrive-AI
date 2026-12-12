// Used by "npm run build:lite": removes the big MediaPipe files from dist/.
// The lite app loads them from the internet instead (jsDelivr + Google).
import { rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
for (const folder of ["dist/mediapipe", "dist/models"]) {
  rmSync(resolve(root, folder), { recursive: true, force: true });
}
console.log("[lite] Removed the heavy MediaPipe files from dist/. They will load from the internet.");
