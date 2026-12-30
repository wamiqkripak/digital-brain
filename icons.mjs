import { chromium } from "playwright-core";
import fs from "node:fs";
const base = "android/app/src/main/res/";
const b = await chromium.launch({
  executablePath:
    "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
});
try {
  const p = await b.newPage();
  const svg = fs.readFileSync("public/mark.svg", "utf8");
  async function draw(w, file, bg, size, round = 0) {
    await p.setViewportSize({ width: w, height: w });
    await p.setContent(
      '<body style="margin:0;display:grid;place-items:center;background:transparent"><div style="height:100%;width:100%;display:grid;place-items:center;background:' +
        bg +
        ";border-radius:" +
        round +
        '%">' +
        svg.replace("<svg ", '<svg width="' + size + '%" ') +
        "</div></body>",
    );
    await p.screenshot({ omitBackground: true, path: file });
  }
  for (let [d, k] of Object.entries({
    mdpi: 1,
    hdpi: 1.5,
    xhdpi: 2,
    xxhdpi: 3,
    xxxhdpi: 4,
  })) {
    const prefix = base + "mipmap-" + d + "/ic_launcher";
    await draw(k * 108, prefix + "_foreground.png", "transparent", 53);
    await draw(k * 48, prefix + ".png", "#0d0e18", 73, 22);
    await draw(k * 48, prefix + "_round.png", "#0d0e18", 70, 50);
  }
  await draw(1024, "public/app-icon.png", "#0d0e18", 70);
} finally {
  await b.close();
}
