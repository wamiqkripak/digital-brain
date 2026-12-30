import "./google-bridge.mjs";
import "./offline-google.mjs"
import "./email-return.mjs"
import {startRelay} from "./upload-relay.mjs"
startRelay()
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("./dist/", import.meta.url));
const mime = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".gz": "application/octet-stream",
  ".wasm": "application/wasm",
  ".jpg": "image/jpeg",
};
http
  .createServer((req, res) => {
    const deny = () => {
      res.writeHead(404);
      res.end();
    };
    if (
      !["127.0.0.1:4182", "localhost:4182"].includes(req.headers.host) ||
      !["GET", "HEAD"].includes(req.method)
    )
      return deny();
    let p;
    try {
      p = path.resolve(
        root,
        "." +
          decodeURIComponent(req.url.split("?")[0] || "/").replace(
            /^\/$/,
            "/index.html",
          ),
      );
    } catch {
      return deny();
    }
    if (
      !p.startsWith(root) ||
      !fs.statSync(p, { throwIfNoEntry: false })?.isFile()
    )
      return deny();
    res.writeHead(200, {
      "Content-Type": mime[path.extname(p)] || "application/octet-stream",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    });
    fs.createReadStream(p).pipe(res);
  })
  .listen(4182, "127.0.0.1", () =>
    console.log("Digital Brain at http://127.0.0.1:4182"),
  );
