import { chromium } from "playwright-core";
import { readdirSync } from "node:fs";
const b = await chromium.launch({
  executablePath:
    "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
});
try {
  const p = await b.newPage();
  p.on("console", (m) => console.log(m.text().slice(0, 200)));
  p.on("response", (r) => {
    if (r.url().includes("/models"))
      console.log(r.status(), r.url().slice(0, 115));
  });
  await p.goto("http://127.0.0.1:4182");
  console.log(
    await p.evaluate(
      async (file) => {
        try {
          let t = await import("/assets/" + file);
          const base = location.origin + "/models/";
          t.env.allowRemoteModels = false;
          t.env.allowLocalModels = true;
          t.env.localModelPath = "/models/";
          t.env.useBrowserCache = false;
          t.env.useWasmCache = false;
          const wasm = t.env.backends.onnx.wasm;
          wasm.numThreads = 1;
          wasm.proxy = false;
          wasm.wasmPaths = { mjs: base + "ort.js", wasm: base + "ort.wasm" };
          const opts = { device: "wasm", dtype: "q8", local_files_only: true };
          console.log(t.env.allowLocalModels, t.env.localModelPath);
          const tokenizer = await t.AutoTokenizer.from_pretrained(
            "all-MiniLM-L6-v2",
            opts,
          );
          console.log("tokenizer ready");
          const embed = await t.pipeline(
            "feature-extraction",
            "all-MiniLM-L6-v2",
            opts,
          );
          console.log(
            "embedded",
            (await embed("test", { pooling: "mean", normalize: true })).data
              .length,
          );
          const proc = await t.AutoProcessor.from_pretrained(
            "clip-vit-base-patch32",
            opts,
          );
          const model = await t.CLIPVisionModelWithProjection.from_pretrained(
            "clip-vit-base-patch32",
            opts,
          );
          const image = await t.RawImage.fromBlob(
            await (await fetch("/app-icon.png")).blob(),
          );
          console.log(
            "image",
            (await model(await proc(image))).image_embeds.data.length,
          );
          const tok = await t.AutoTokenizer.from_pretrained(
            "clip-vit-base-patch32",
            opts,
          );
          const enc = await t.CLIPTextModelWithProjection.from_pretrained(
            "clip-vit-base-patch32",
            opts,
          );
          return (
            await enc(
              tok(["test"], {
                padding: true,
                truncation: true,
                max_length: 77,
              }),
            )
          ).text_embeds.data.length;
        } catch (e) {
          return e.toString().slice(0, 280);
        }
      },
      readdirSync("dist/assets").find((f) => f.startsWith("transformers.web")),
    ),
  );
} finally {
  await b.close();
}
