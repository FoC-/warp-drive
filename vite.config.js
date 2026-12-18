import { defineConfig } from "vite";
import glsl from "vite-plugin-glsl";

export default defineConfig({
  plugins: [glsl()],
  build: {
    target: "esnext",
    // Blockly ships as one pre-minified file (~730 kB) that cannot be split further, so it gets its
    // own vendor chunk (above). App code is ~60 kB. Raise the limit just enough for that one chunk.
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        // Keep the editor library in its own long-cacheable chunk, separate from app code.
        manualChunks(id) {
          if (id.includes("node_modules/blockly")) return "blockly";
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.js"],
  },
});
