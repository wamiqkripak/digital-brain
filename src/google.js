import { Capacitor, registerPlugin } from "@capacitor/core";
import {archive,incoming} from "./vault";
import {native as google,activeAccount,googleRead,clearAccounts} from "./accounts"
import { webGoogle, authorizeWeb } from "./googleWeb";

const drive = "https://www.googleapis.com/drive/v3/files";
const gmail = "https://gmail.googleapis.com/gmail/v1/users/me";
const auth = new Map();
let lifecycle = new AbortController();
export function forgetGoogle() {
 clearAccounts()
  auth.clear();
  checked.clear();
  lifecycle.abort();
  lifecycle = new AbortController();
}
async function token(service, interactive) {
  if (Capacitor.getPlatform() !== "android" && !webGoogle)
    throw Error(
      "Google sign-in is available in the Android build after OAuth setup.",
    );
  const current = auth.get(service);
  if (current?.until > Date.now()) return current.value;
  const signal = lifecycle.signal;
  if (webGoogle && !interactive) throw Error("Reconnect your Google account.");
  const { token: value, expires = 3600 } = webGoogle
    ? await authorizeWeb(service, signal)
    : await google.authorize({ service, interactive });
  if (signal.aborted) throw Error("Session closed.");
  const grant = {
    value,
    until: Date.now() + Math.min(3300, Math.max(1, expires - 60)) * 1000,
  };
  for (const key of service === "both" ? ["gmail", "drive"] : [service])
    auth.set(key, grant);
  setTimeout(
    () => {
      for (const [k, item] of auth) if (item === grant) auth.delete(k);
    },
    Math.max(0, grant.until - Date.now()),
  ).unref?.();
  return value;
}
export function googleReady() {
  return ["gmail", "drive"].every((k) => auth.get(k)?.until > Date.now());
}
export async function checkGoogle() {
  if (!webGoogle) throw Error("Connect each service on Android.");
  if (!googleReady()) await token("both", true);
  try {
    await request("gmail", gmail + "/profile?fields=messagesTotal", false);
    await request("drive", drive + "?pageSize=1&fields=nextPageToken", false);
  } catch (err) {
    auth.delete("gmail");
    auth.delete("drive");
    throw err;
  }
}
async function request(service, url, interactive = true, init = {},connection=null) {
 if(service!=="backup"&&(connection||activeAccount()))return googleRead(connection||activeAccount(),url,lifecycle.signal)
  const signal = lifecycle.signal;
  if (!interactive && document.hidden && !webGoogle)
    throw Error("Sync paused.");
  const bearer = await token(service, interactive);
  const res = await fetch(url, {
    ...init,
    headers: { ...init.headers, Authorization: "Bearer " + bearer },
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
  });
  if (res.status === 401) auth.delete(service);
  if (!res.ok)
    throw Error(
      {
        401: "Google session expired. Reconnect.",
        403: "Permission denied. Check Google consent and the API configuration.",
        429: "Google request limit reached. Sync paused.",
      }[res.status] ||
        "Google request failed (" +
          res.status +
          "). Your local vault is unchanged.",
    );
  return res;
}
const id = (x) => encodeURIComponent(x);
const safeName = (s) => s.replace(/[\\/:*?"<>|]/g, "_").slice(-108);
export async function mailPage({
  query = "",
  page = "",
  auto = false,
  known = [],
  probe = false,
  account,
  checkOnly = false,connection=null,limit=20,
} = {}) {
  const opts = new URLSearchParams({
    maxResults:String(limit),
    includeSpamTrash: "true",
  });
  if (query.trim()) opts.set("q", query.trim());
  if (page) opts.set("pageToken", page);
  const profile = await (
    await request("gmail", gmail + "/profile", !auto,{},connection)
  ).json();
  if (account && profile.emailAddress !== account)
    throw Error("Gmail account changed. Reconnect.");
  if (probe) return profile;
  const pageData = await (
    await request("gmail", gmail + "/messages?" + opts, !auto,{},connection)
  ).json();
  const files = [];
  for (const m of pageData.messages || []) {
    const ref = "gmail:" + profile.emailAddress + ":" + m.id;
    if (known.includes(ref)) continue;
    if (checkOnly) return { files: [true] };
    const value = await (
      await request(
        "gmail",
        gmail + "/messages/" + id(m.id) + "?format=raw",
        !auto,{},connection
      )
    ).json();
    if (!value.raw || value.raw.length > 13981016) continue;
    const bytes = Uint8Array.from(
      atob(value.raw.replaceAll("-", "+").replaceAll("_", "/")),
      (c) => c.charCodeAt(0),
    );
    const file = new File([bytes], m.id + ".eml", { type: "message/rfc822" });
    file.ref = ref;
    file.owner = profile.emailAddress;
    file.when = Number(value.internalDate);
    files.push(file);
  }
  return {
    files, ids:(pageData.messages||[]).map(m=>m.id),
    next: pageData.nextPageToken || "",
    email: profile.emailAddress,
  };
}
const docs = {
  "application/vnd.google-apps.document": ["application/pdf", ".pdf"],
  "application/vnd.google-apps.spreadsheet": ["text/csv", ".csv"],
  "application/vnd.google-apps.presentation": ["application/pdf", ".pdf"],
};
export async function drivePage(q, page,connection=null,limit=50) {
  const query =
    "trashed=false and mimeType!='application/vnd.google-apps.folder'" +
    (q ? " and name contains '" + q.replace(/['\\]/g, "\\$&") + "'" : "");
  const p = new URLSearchParams({
    q: query,
    fields: "nextPageToken,files(id,name,mimeType,size,modifiedTime)",
    orderBy: "modifiedTime desc",
    pageSize:limit,
  });
  if (page) p.set("pageToken", page);
  const r = await (await request("drive", drive + "?" + p,true,{},connection)).json();
  return {
    ...r,
    ids:(r.files||[]).map(f=>f.id+':'+f.modifiedTime),
    files: (r.files||[]).filter(
      (f) =>
        (docs[f.mimeType] ||
          /\.(jpg|webp|jpeg|png|txt|md|pdf|csv|eml|mp4|mov|webm)$/i.test(
            f.name,
          )) &&
        Number(f.size || 0) <= 10485760,
    ),
  };
}
export async function driveFile(f,connection=null) {
  const format = docs[f.mimeType];
  const res = await request(
    "drive",
    drive +
      "/" +
      id(f.id) +
      (format ? "/export?mimeType=" + id(format[0]) : "?alt=media"),true,{},connection
  );
  const blob=await res.blob();
  if(!blob.size||blob.size>10485760)throw Error("Drive export is empty or exceeds 10 MB.");
  const file = new File(
    [blob],
    safeName(f.name) + (format ? format[1] : ""),
    { type: format?.[0] || f.mimeType },
  );
  file.ref = "drive:" + f.id + ":" + f.modifiedTime;
  file.owner=(connection||activeAccount())?.email||"";
  file.when=Date.parse(f.modifiedTime)||Date.now();
  return file;
}
export function summarize(items) {
  const counts = new Map(),
    targets = [];
  for (const item of items) {
    const from = item.text.match(/^From:\s*([^\n]+)/)?.[1] || "Unknown";
    counts.set(from, (counts.get(from) || 0) + 1);
    const line = item.text
      .split(/\n|[.?!] /)
      .find((t) =>
        /\b(action required|deadline|please (send|reply|confirm|review)|due (by|on)|expires? on|respond by|meeting at|invoice due)\b/i.test(
          t,
        ),
      );
    if (line) targets.push({ item, line: line.trim().slice(0, 180) });
  }
  return {
    senders: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5),
    targets: targets.slice(0, 15),
  };
}
export async function snapshots(interactive = true) {
  const params = new URLSearchParams({
    spaces: "appDataFolder",
    q: "trashed=false and name contains 'brain-v2-'",
    fields: "files(id,name,modifiedTime,size)",
    pageSize: 20,
    orderBy: "modifiedTime desc",
  });
  return (
    (await (await request("backup", drive + "?" + params, interactive)).json())
      .files || []
  );
}
export async function downloadSnapshot(item, interactive = true) {
  return new File(
    [
      await (
        await request(
          "backup",
          drive + "/" + id(item.id) + "?alt=media",
          interactive,
        )
      ).blob(),
    ],
    item.name,
  );
}
export async function pushSnapshot(v, interactive, rolling = false) {
  const versions = await snapshots(interactive);
  const name = rolling
    ? (await pairPrefix(v)) + crypto.randomUUID() + ".brain"
    : "brain-v2-" + v.rev + ".brain";
  if (versions.some((x) => x.name === name)) return "Already backed up";
  return upload(v, interactive, rolling, name);
}
async function upload(v, interactive, rolling, name, fileId) {
  const generation = lifecycle;
  const blob = await archive(v);
  if (generation.signal.aborted) throw Error("Session closed.");
  const boundary = "db" + crypto.randomUUID();
  const metadata = JSON.stringify(
    fileId
      ? { appProperties: { revision: v.rev } }
      : {
          name,
          appProperties: { revision: v.rev },
          parents: ["appDataFolder"],
        },
  );
  const body = new Blob(
    [
      "--" +
        boundary +
        "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
        metadata +
        "\r\n--" +
        boundary +
        "\r\nContent-Type: application/octet-stream\r\n\r\n",
      blob,
      "\r\n--" + boundary + "--\r\n",
    ],
    { type: "multipart/related; boundary=" + boundary },
  );
  const result = await (
    await request(
      "backup",
      "https://www.googleapis.com/upload/drive/v3/files" +
        (fileId ? "/" + id(fileId) : "") +
        "?uploadType=multipart&fields=id,size",
      interactive,
      { method: fileId ? "PATCH" : "POST", body },
    )
  ).json();
  if (!result.id || Number(result.size) !== blob.size)
    throw Error("Drive upload could not be verified. Keep a local backup.");
  return rolling ? result.id : "Encrypted snapshot saved";
}
async function pairPrefix(v) {
  const h = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(v.rs),
  );
  return (
    "brain-v2-sync-" +
    Array.from(new Uint8Array(h).slice(0, 12), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("") +
    "-"
  );
}
const checked = new Map();
export async function syncDevices(session, active) {
  const { syncFile } = session.state.preferences;
  if (!syncFile) throw Error("Pair this device first.");
  const prefix = await pairPrefix(session.v);
  if (!active()) return [];
  const params = new URLSearchParams({
    spaces: "appDataFolder",
    q: "trashed=false and name contains '" + prefix + "'",
    fields: "files(id,name,size,appProperties,modifiedTime)",
    orderBy: "modifiedTime desc",
    pageSize: 100,
  });
  const list =
    (await (await request("backup", drive + "?" + params, false)).json())
      .files || [];
  const own = list.find((file) => file.id === syncFile);
  if (!own || !active()) throw Error("Drive pairing unavailable.");
  if (own.appProperties?.revision !== session.v.rev)
    await upload(session.v, false, true, own.name, syncFile);
  if (!session.key2) return [];
  for (const file of list) {
    if (!active()) break;
    if (
      file.id === syncFile ||
      checked.get(file.id) === file.modifiedTime ||
      !file.name.startsWith(prefix)
    )
      continue;
    const data = await downloadSnapshot(file, false);
    if (!active()) break;
    const additions = await incoming(data, session);
    if (additions.length) return additions;
    checked.set(file.id, file.modifiedTime);
  }
  return [];
}
