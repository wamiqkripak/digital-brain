import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
const b = await chromium.launch({
  executablePath:
    "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
  headless: true,
});
try {
  for (const [width, height, name] of [
    [393, 852, "phone"],
    [1366, 850, "desktop"],
    [360, 740, "small"],
  ]) {
    const p = await b.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
    });
    p.on("pageerror", (err) => console.error(err.message));
    p.on("console", (e) => {
      if (e.type() === "error") console.error(e.text().slice(0, 230));
    });
    await p.goto("http://127.0.0.1:4182");
    await p.waitForSelector(".brain", { timeout: 6000 });
    await p.evaluate(async () => {
      await document.fonts.ready;
      await document.querySelector(".brain").decode();
    });
    await p.screenshot({ path: "./checks/" + name + ".png" });
    if (name === "phone") {
      await p.getByLabel("Search memories").fill("Instagram");
      await p.screenshot({ path: "./checks/search.png" });
      await p.getByLabel("Clear search").click();
      await p.getByLabel("Preview Kyoto in spring").click();
      await p.screenshot({ path: "./checks/detail.png" });
    }
    await p.close();
  }
} finally {
  await b.close();
}
