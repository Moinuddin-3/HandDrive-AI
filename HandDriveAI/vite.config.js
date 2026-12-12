import { defineConfig } from "vite";

export default defineConfig({
  // Relative paths: the built app works on any host and in any sub-folder
  // (for example https://yourname.github.io/handdrive-ai/).
  base: "./",
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        // MediaPipe in its own file so it can be cached separately from our code
        manualChunks: {
          mediapipe: ["@mediapipe/tasks-vision"],
          three: ["three"],
          rapier: ["@dimforge/rapier3d-compat"],
        },
      },
    },
  },
  server: { host: "localhost", port: 5173 },
});
