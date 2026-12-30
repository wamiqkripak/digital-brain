import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath:
    "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
});
try {
  const p = await b.newPage();
  p.setDefaultTimeout(18000);
  const warnings = [];
  p.context().on("page", (tab) => {
    tab.on("pageerror", (e) => warnings.push(e.name));
    tab.on("console", (m) => {
      if (m.type() === "error") warnings.push(m.text().slice(0, 90));
    });
  });
  await p.route('http://127.0.0.1:4184/status',r=>r.fulfill({json:{ready:false}}));await p.goto("http://127.0.0.1:4182/#google");
  const [w] = await Promise.all([
    p.waitForEvent("popup"),
    p.getByText("Connect Gmail and Drive", { exact: true }).click(),
  ]);
  await w.waitForLoadState("load");
  console.log(
    "Test origin",
    new URL(w.url()).origin,
    await w.locator("h1").innerText(),
    await w.locator("#status").innerText(),
    warnings.slice(0, 2),
  );
  assert.equal(await w.getByRole("button").isEnabled(), true);
  console.log("PASS actual GIS loaded from isolated sign-in page in Brave");
  await w.close();
} finally {
  await b.close();
}
