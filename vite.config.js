import { readdirSync, readFileSync } from "node:fs";
import { defineConfig } from "vite";
import glsl from "vite-plugin-glsl";

/**
 * Serve Blockly's icons, cursors and sounds from our own site. Without this, Blockly loads them from
 * static.blockly.com. They are copied from node_modules at build time and served from there in dev.
 */
function blocklyMedia() {
  const source = new URL("./node_modules/blockly/media/", import.meta.url);
  const types = { svg: "image/svg+xml", png: "image/png", gif: "image/gif", mp3: "audio/mpeg", cur: "image/x-icon" };
  const names = readdirSync(source);
  return {
    name: "warp-drive-blockly-media",
    configureServer(server) {
      server.middlewares.use("/blockly-media", (req, res, next) => {
        const name = req.url.slice(1).split("?")[0];
        if (!names.includes(name)) return next();
        res.setHeader("Content-Type", types[name.split(".").pop()] ?? "application/octet-stream");
        res.end(readFileSync(new URL(name, source)));
      });
    },
    generateBundle() {
      for (const name of names) {
        this.emitFile({
          type: "asset",
          fileName: `blockly-media/${name}`,
          source: readFileSync(new URL(name, source)),
        });
      }
    },
  };
}

export default defineConfig({
  // Relative URLs, so the same build works at a domain root, under a project path such as
  // https://<user>.github.io/warp-drive/, and in a fork with another name.
  base: "./",
  plugins: [glsl(), blocklyMedia()],
  build: {
    target: "esnext",
    // Blockly ships as one pre-minified file (~730 kB) that cannot be split further, so it gets its
    // own vendor chunk (above). App code is ~300 kB. Raise the limit just enough for that one chunk.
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
    // Some Blockly tests are slow on a loaded machine or a small CI runner. A real hang or failed
    // assertion still fails the run; it only takes longer to be reported.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
