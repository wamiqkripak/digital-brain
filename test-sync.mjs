import { chromium } from "playwright-core";
import { build } from "esbuild";
import assert from "node:assert/strict";
const bundle = await build({
  stdin: {
    contents: 'export * from "./src/vault.js"; export * from "./src/google.js"',
    resolveDir: process.cwd(),
  },
  plugins: [
    {
      name: "fake-android",
      setup(b) {
        b.onResolve({ filter: /^@capacitor\/core$/ }, () => ({
          namespace: "test",
          path: "native",
        }));
        b.onLoad({ filter: /.*/, namespace: "test" }, () => ({
          contents:
            "export const Capacitor={getPlatform:()=> 'android'},registerPlugin=()=>({authorize:async()=>({token:'fixture'})})",
        }));
      },
    },
  ],
  bundle: true,
  format: "esm",
  write: false,
});
const browser = await chromium.launch({
  executablePath:
    "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
});
const origin = "https://android.test";
const store = new Map();
let seq = 0;
async function device() {
  const p = await browser.newPage();
  await p.route("**/*", (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin === origin)
      return route.fulfill(
        url.pathname === "/test.js"
          ? { contentType: "text/javascript", body: bundle.outputFiles[0].text }
          : { contentType: "text/html", body: "<html></html>" },
      );
    const json = (value) =>
      route.fulfill({
        headers: { "Access-Control-Allow-Origin": origin },
        json: value,
      });
    if (req.method() === "OPTIONS")
      return route.fulfill({
        headers: {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "GET,POST,PATCH",
          "Access-Control-Allow-Headers": "authorization,content-type",
        },
      });
    if (req.headers().authorization !== "Bearer fixture") return route.abort();
    if (url.hostname === "gmail.googleapis.com") {
      if (url.pathname.endsWith("profile"))
        return json({ emailAddress: "synthetic@example.com" });
      if (url.pathname.endsWith("messages"))
        return json({
          messages: [{ id: "old" }, { id: "new" }],
          nextPageToken: "second",
        });
      if (url.pathname.endsWith("new"))
        return json({
          raw: Buffer.from(
            "From: test@example.com\r\nSubject: Invoice\r\n\r\nPlease confirm lunch",
          ).toString("base64url"),
        });
      return route.abort();
    }
    if (url.hostname !== "www.googleapis.com") return route.abort();
    const id = url.pathname.split("/").at(-1);
    if (req.method() === "GET") {
      if (url.searchParams.has("alt"))
        return route.fulfill({
          headers: { "Access-Control-Allow-Origin": origin },
          body: store.get(id).data,
        });
      if (!url.searchParams.has("spaces"))
        return json({
          files: [
            { id: "file1", name: "hello.pdf", size: "100" },
            { id: "file2", name: "secret.exe" },
          ],
        });
      return json({ files: Array.from(store.values()).map((x) => x.meta) });
    }
    const buf = req.postDataBuffer();
    const meta = JSON.parse(
      buf
        .subarray(buf.indexOf(123), buf.indexOf("\r\n--", buf.indexOf(123)))
        .toString(),
    );
    const data = buf.subarray(buf.indexOf("BRN1"), buf.lastIndexOf("\r\n--"));
    const key = req.method() === "PATCH" ? id : "file-" + store.size;
    const record = {
      ...store.get(key)?.meta,
      ...meta,
      id: key,
      modifiedTime: String(++seq),
      size: String(data.length),
    };
    store.set(key, { meta: record, data });
    return json(record);
  });
  await p.goto(origin);
  await p.evaluate(async () => {
    window.api = await import("/test.js");
  });
  return p;
}
try {
  const a = await device(),
    b = await device();
  assert.deepEqual(
    await a.evaluate(async () => {
      const m = await api.mailPage({
        known: ["gmail:synthetic@example.com:old"],
      });
      const d = await api.drivePage("summer's");
      const digest = api.summarize([{ text: await m.files[0].text() }]);
      let rejected = false;
      try {
        await api.mailPage({ account: "changed@example.com" });
      } catch {
        rejected = true;
      }
      return [
        m.files.length,
        m.next,
        m.files[0].owner,
        d.files.length,
        digest.targets.length,
        rejected,
      ];
    }),
    [1, "second", "synthetic@example.com", 1, 1, true],
  );
  console.log(
    "PASS simulated Gmail pagination, deduplication, synthesis, account mismatch and Drive filtering",
  );
  await a.evaluate(async () => {
    const v = await api.prepare("sample only", "recovery", {
      items: [],
      preferences: { cloud: true, autoMail: true, syncFile: "obsolete" },
    });
    await api.install(v);
    window.s = await api.unlock(v, "sample only", true);
    const syncFile = await api.pushSnapshot(v, true, true);
    s = await api.save(s, {
      ...s.state,
      preferences: { ...s.state.preferences, syncFile },
    });
  });
  const flags = await b.evaluate(async () => {
    const remote = (await api.snapshots())[0];
    const backup = await api.downloadSnapshot(remote);
    const { v, files } = await api.recoverFile(
      backup,
      "recovery",
      "second fixture",
    );
    await api.install(v, files);
    window.s = await api.unlock(v, "second fixture", true);
    const flags = s.state.preferences;
    const syncFile = await api.pushSnapshot(v, true, true);
    s = await api.save(s, {
      ...s.state,
      preferences: { ...flags, cloud: true, syncFile },
    });
    return flags;
  });
  assert.deepEqual(flags, { cloud: false, autoMail: false, autoPhotos: false });
  console.log("PASS encrypted recovery clears permissions on second device");
  await a.evaluate(async () => {
    s = await api.save(s, {
      ...s.state,
      items: [
        {
          id: "one",
          secret: true,
          title: "Secret title",
          mime: "text/plain",
          file: new File(["secret original"], "example.txt"),
        },
      ],
    });
    await api.syncDevices(s, () => true);
  });
  assert.equal(store.size, 2);
  for (const x of store.values())
    for (const needle of ["Secret title", "secret original", "sample only"])
      assert.ok(!x.data.includes(needle));
  assert.deepEqual(
    await b.evaluate(async () => {
      const locked = await api.syncDevices({ ...s, key2: null }, () => true);
      const add = await api.syncDevices(s, () => true);
      s = await api.save(s, { ...s.state, items: add });
      const result = await (await api.original(s.state.items[0])).text();
      s = await api.save(s, {
        ...s.state,
        items: [{ title: "Return journey", id: "two" }],
        removed: ["one"],
      });
      const again = await api.syncDevices(s, () => true);
      return [locked.length, add.length, add[0].secret, result, again.length];
    }),
    [0, 1, true, "secret original", 0],
  );
  assert.equal(
    await a.evaluate(
      async () => (await api.syncDevices(s, () => true))[0].title,
    ),
    "Return journey",
  );
  console.log(
    "PASS simulated Drive sync both directions, encrypted attachment, private lock, no resurrection after delete",
  );
} finally {
  await browser.close();
}
