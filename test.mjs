import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { search, empty, risk, sample, related, classify } from "./src/model.js";
import { performance } from "node:perf_hooks";
const results = [];
const ok = (s) => {
  results.push(s);
  console.log("PASS", s);
};
const fixture = Array.from({ length: 3000 }, (_, idx) => ({
  id: idx,
  title: "Screenshot " + idx,
  text:
    idx === 1728
      ? "Instagram backup codes FAKE FOR TEST"
      : "Photo of ocean and clouds",
  kind: "Photo",
  tags: [],
}));
const t = performance.now();
assert.equal(search(fixture, "find my instagram backup codes")[0].id, 1728);
ok(
  "3,000 synthetic OCR strings · " +
    Math.round(performance.now() - t) +
    "ms · no OCR timing included",
);
assert.equal(risk("Instagram backup codes"), true);
assert.equal(
  related({ hash: "abc", id: "a" }, { hash: "abc", id: "b" }, empty()),
  true,
);
const guess = classify("Instagram receipt");
assert.equal(
  classify("Instagram receipt", { [guess.sig]: "Work" }).folder,
  "Work",
);
ok("Protection rule, exact file match, learned folder");
const b = await chromium.launch({
  executablePath:
    "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
});
const url = "http://127.0.0.1:4182";
const pass = "fictional local test only",
  updated = "new fictional test only";
const failures = [];
let p;
async function page() {
  const context = await b.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const tab = await context.newPage();
  tab.setDefaultTimeout(105000);
  tab.on("pageerror", (e) => {
    console.error(e.message.slice(0, 160));
    failures.push(e.message);
  });
  tab.on("console", (e) => {
    if (e.type() === "error" || e.type() === "warning")
      console.error(e.text().slice(0, 180));
  });
  tab.on("request", (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(url + "/") && r.url()!=='http://127.0.0.1:4184/status')
      failures.push("External request " + r.url().split("/")[2]);
  });
  await tab.goto(url);
  return tab;
}
const click = async (s) => p.locator(s).first().click();
const button = async (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const fill = async (s, t) => p.locator(s).first().fill(t);
const see = async (t) =>
  p
    .getByText(t, { exact: true })
    .filter({ visible: true })
    .first()
    .waitFor({ state: "visible" });
const shot = async (name) =>
  p.screenshot({ path: "./checks/" + name + ".png" });
async function files(list) {
  await button("Add memory");
  await p.locator("input[hidden]").setInputFiles(list);
  await p.getByText("Review import").waitFor({ timeout: 60000 });
}
try {
  p = await page();
  await button("Preview Kyoto in spring");
  await see("Related memories");
  await button("Close");
  await button("Expand map");
  await button("Zoom in");
  await button("Reset map");
  await button("Close full map");
  await button("Review");
  await button("Select all");
  await click(".page .sectionTop .sub");
  await see("All caught up");
  await button("Library");
  await button("Photos");
  assert.equal(await p.locator(".page .memory").count(), 3);
  ok("Map, preview, zoom, review batch and library filters");
  await button("Add memory");
  await see("Create your brain");
  await shot("setup");
  await fill(".password input", pass);
  await fill("form>label>input[type=password]", pass);
  await button("Continue");
  const code = await p.locator(".keycode").innerText();
  await click("input[type=checkbox]");
  await button("Open my brain");
  await see("Add memory");
  await click(".option");
  await fill("dialog input", "Orchid conference");
  await fill("textarea", "September trip with Aya");
  await button("Save memory");
  await see("Orchid conference");
  ok("Setup, private recovery code and local note");
  const email = Buffer.from(
    "From: desk@example.com\r\nTo: sample@example.com\r\nSubject: Tokyo meeting\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nPlease confirm the visit to the lighthouse after lunch.",
  );
  await files([
    { name: "message.eml", mimeType: "message/rfc822", buffer: email },
  ]);
  await button("Save 1 memory");
  await p.locator("dialog").waitFor({ state: "detached" });
  await see("Tokyo meeting");
  await fill("input[type=search]", "lighthouse");
  await see("Tokyo meeting");
  await button("Clear search");
  ok("Local EML import and search");
  const part = (subject) =>
    "From mail@example.com Sat Feb 15 09:00:00 2025\nSubject: " +
    subject +
    "\nFrom: mail@example.com\nTo: studio@example.com\n\nA saved message.\n";
  await files([
    {
      name: "mail.mbox",
      mimeType: "application/mbox",
      buffer: Buffer.from(part("Keep sample") + part("Excluded letter")),
    },
  ]);
  assert.equal(await p.locator(".importRow").count(), 2);
  await p
    .locator(".importRow")
    .last()
    .getByText("Exclude", { exact: true })
    .click();
  await button("Save 1 memory");
  await p.locator("dialog").waitFor({ state: "detached" });
  await see("Keep sample");
  await fill("input[type=search]", "Excluded");
  await see("No memories found");
  await button("Clear search");
  ok("MBOX parsing and exclusion before saving");
  const image = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 850;
    c.height = 155;
    const g = c.getContext("2d");
    g.fillStyle = "white";
    g.fillRect(0, 0, 850, 155);
    g.fillStyle = "black";
    g.font = "bold 54px Arial";
    g.fillText("Instagram backup codes", 45, 90);
    return c.toDataURL().split(",")[1];
  });
  await files([
    {
      name: "screenshot.png",
      mimeType: "image/png",
      buffer: Buffer.from(image, "base64"),
    },
  ]);
  assert.ok(
    await p.locator(".importRow input").isChecked(),
    "OCR must detect sensitive text",
  );
  await button("Save 1 memory");
  await see("Private search");
  await fill(".password input", pass);
  await button("Unlock");
  await see("screenshot");
  await button("Hide private");
  await fill("input[type=search]", "Instagram");
  await see("No memories found");
  assert.equal(
    await p
      .locator("body")
      .innerText()
      .then((t) => t.includes("screenshot.png")),
    false,
  );
  await button("Private search");
  await fill(".password input", "bad");
  await button("Unlock");
  await see("Could not unlock. Check your passphrase.");
  await fill(".password input", pass);
  await button("Unlock");
  await see("screenshot");
  await click(".main .memory");
  await p.locator("dialog .asset img").waitFor();
  assert.match(
    await p.locator(".extract").innerText(),
    /Instagram backup codes/i,
  );
  await button("Close");
  await button("Clear search");
  ok("Real local OCR, hidden results, failed authentication and unlock");
  const pdfPage = await p.context().newPage();
  await pdfPage.setContent(
    "<h1>Orchid conference</h1><p>Local document search sample</p>",
  );
  const pdf = await pdfPage.pdf({ width: "6in", height: "4in" });
  await pdfPage.close();
  await files([
    { name: "export.pdf", mimeType: "application/pdf", buffer: pdf },
  ]);
  await button("Save 1 memory");
  await p.locator("dialog").waitFor({ state: "detached" });
  await see("export");
  await p.locator(".main .memory").filter({ hasText: "export" }).click();
  assert.match(
    await p.locator(".extract").innerText(),
    /Orchid|Digital Brain|Tokyo/i,
  );
  await button("Close");
  ok("PDF searchable text");
  await button("Settings");
  const dl = p.waitForEvent("download");
  await p.getByText("Export encrypted backup").click();
  const backup = readFileSync(await (await dl).path());
  for (const secret of [
    pass,
    code,
    "lighthouse",
    "Orchid",
    "screenshot.png",
    "Instagram",
    "Tokyo",
  ])
    assert.ok(!backup.includes(secret));
  await p.getByText("Lock now").click();
  await see("Welcome back");
  await p.reload();
  await see("Welcome back");
  await fill(".password input", pass);
  await button("Unlock");
  await see("Tokyo meeting");
  assert.ok(!(await p.locator("body").innerText()).includes("screenshot.png"));
  ok("Encrypted backup and persistence through lock and reload");
  p = await page();
  await button("Sample brain");
  await button("Restore a backup");
  await p.locator(".drop input").setInputFiles({
    name: "test.brain",
    mimeType: "application/octet-stream",
    buffer: backup,
  });
  await fill("input[autocomplete=off]", "bad recovery code");
  await fill(".password input", updated);
  await fill("form>label>input[type=password]", updated);
  await button("Recover vault");
  await see("Check your recovery code and backup file.");
  await fill("input[autocomplete=off]", code);
  const damaged = Buffer.from(backup);
  damaged[damaged.length - 1] ^= 1;
  await p.locator(".drop input").setInputFiles({
    name: "tampered.brain",
    mimeType: "application/octet-stream",
    buffer: damaged,
  });
  await button("Recover vault");
  await see("Check your recovery code and backup file.");
  await p.locator(".drop input").setInputFiles({
    name: "valid.brain",
    mimeType: "application/octet-stream",
    buffer: backup,
  });
  await button("Recover vault");
  await see("Tokyo meeting");
  ok("Rejected wrong recovery code and modified backup before installation");
  await button("Private search");
  await fill(".password input", updated);
  await button("Unlock");
  await see("screenshot");
  await p.locator(".main .memory").filter({ hasText: "screenshot" }).click();
  await p.locator("dialog .asset img").waitFor();
  assert.equal(
    await p.locator("dialog img").evaluate(async (i) => {
      await i.decode();
      return i.naturalWidth;
    }),
    850,
  );
  ok(
    "Recovery on fresh browser profile with new passphrase and original image",
  );
  await button("Close");
  const portal = async (t) => {
    await button("Connections and AI");
    await p.locator("dialog button.connection").filter({ hasText: t }).first().click();
  };
  await button("Connections and AI");
  await p.waitForTimeout(4600);
  await shot("connections");
  await p
    .locator("dialog button")
    .filter({ hasText: "Chat histories" })
    .first()
    .click();
  await p.locator("dialog select").selectOption({ label: "Antigravity" });
  await fill(
    "dialog textarea",
    "Our team discussed a bicycle trip to Vancouver in July.",
  );
  await button("Review transcript");
  await button("Save 1 memory");
  await p.locator("dialog").waitFor({ state: "detached" });
  await fill("input[type=search]", "Vancouver");
  await p.locator(".main .memory").first().waitFor();
  await button("Clear search");
  ok("Antigravity transcript import, save and search");
  if (process.env.TEST_VIDEO) {
    await files([
      {
        name: "animated.webm",
        mimeType: "video/webm",
        buffer: readFileSync(process.env.TEST_VIDEO),
      },
    ]);
    await button("Save 1 memory");
    await p.locator("dialog").waitFor({ state: "detached" });
  }
  await portal("AI search");
  await button("Index visible memories");
  await p
    .getByText(/AI index saved locally|Could not index/)
    .first()
    .waitFor({ timeout: 150000 });
  await p.getByRole("button", { name: "Toggle AI search" }).first().waitFor();
  await fill("input[type=search]", "cycling in Canada");
  await p.locator(".main .memory").first().waitFor({ timeout: 45000 });
  await shot("semantic");
  assert.match(await p.locator(".main").innerText(), /Antigravity/i);
  await button("Clear search");
  ok("Offline MiniLM and CLIP inference, semantic match without exact wording");
  if (process.env.TEST_VIDEO) {
    await fill("input[type=search]", "animated");
    await p
      .locator(".main .memory")
      .filter({ hasText: /animated/i })
      .first()
      .click();
    await fill('[aria-label="Describe a scene"]', "colorful stripes");
    await button("Find");
    await p
      .getByText(/Jump to closest frame/)
      .first()
      .waitFor({ timeout: 20000 });
    assert.equal(await p.locator(".filmstrip img").count(), 5);
    await button("Preview scene 4");
    await p.waitForFunction(
      () => document.querySelector("video")?.currentTime > 1,
    );
    await shot("scenes");
    await button("Close");
    await button("Clear search");
    ok("Offline video sampling, visual query and timestamp jump");
  }
  await button("Hide private");
  await fill("input[type=search]", "Instagram");
  await p.waitForTimeout(1300);
  assert.doesNotMatch(await p.locator("body").innerText(), /screenshot/i);
  await button("Clear search");
  ok("Private item absent from semantic results while hidden");
  await portal("Membership");
  await see("premium");
  await p.locator(".tierThumb img").evaluateAll(imgs=>Promise.all(imgs.map(x=>x.decode())))
  await p.waitForTimeout(520)
  await shot("membership");
  for (const [brain, gb] of [
    ["Ember", 20],
    ["Tide", 50],
    ["Pulse", 100],
  ]) {
    await button("Preview " + brain);
    await p.locator(".brainPeek img").evaluate(async (img) => {
      await img.decode();
      if (!img.naturalWidth) throw Error("Image missing");
    });
    assert.match(
      await p.locator(".brainPeek").innerText(),
      new RegExp(gb + " GB"),
    );
    await p.waitForTimeout(460)
    await shot(brain.toLowerCase())
    await button("Close preview");
  }
  assert.match(await p.locator(".storageHead").innerText(), /Free · 5 GB/);
  assert.equal(await p.locator("img.brain").getAttribute("src"), "/brain.png");
  ok("Three supplied paid brain previews, plan sizes and free map isolation");
  await button("Close");
  await portal("Gmail");
  assert.ok(
    await p
      .getByRole("button", { name: "Connect and review latest" })
      .isEnabled(),
  );
  await p
    .locator("dialog")
    .getByText(/Please confirm/)
    .first()
    .waitFor();
  await shot("digest");
  ok("Membership preview and local Google connection controls");
  assert.deepEqual(failures, []);
  ok("No external HTTP requests or runtime errors in tested flows");
} catch (ex) {
  if (p) {
    await shot("failure");
    console.error(
      (await p.locator("body").innerText())
        .replace(/[0-9a-f]{6}-[a-f0-9-]+/g, "[redacted]")
        .slice(-340),
    );
  }
  console.error(ex.message.slice(0, 500), ex.stack.split("\n").at(-1));
  process.exitCode = 1;
} finally {
  await b.close();
}
