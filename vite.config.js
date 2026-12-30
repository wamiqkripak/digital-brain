import { defineConfig } from "vite";
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
mkdirSync("public/ocr", { recursive: true });
for (const name of [
  "tesseract-core-simd-lstm.wasm.js",
  "tesseract-core-lstm.wasm.js",
])
  copyFileSync("node_modules/tesseract.js-core/" + name, "public/ocr/" + name);
copyFileSync(
  "node_modules/tesseract.js/dist/worker.min.js",
  "public/ocr/worker.min.js",
);
writeFileSync(
  "public/ocr/eng.traineddata",
  gunzipSync(
    readFileSync(
      "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
    ),
  ),
);
copyFileSync(
  "node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
  "public/pdf-worker.js",
);
mkdirSync("public/models", { recursive: true });
for (const [source, target] of [
  ["mjs", "js"],
  ["wasm", "wasm"],
])
  copyFileSync(
    "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify." +
      source,
    "public/models/ort." + target,
  );
export default defineConfig({
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 1200,
    assetsInlineLimit: 0,
  },
  server: { host: "127.0.0.1" },
});
