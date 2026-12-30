import { openDB } from "idb";
import {databaseName} from './spaces'
import { checkGrowth } from "./tiers";
const metadataSize = (v) => new Blob([JSON.stringify(v)]).size;
export async function storageBytes(v) {
  if (!v) return 0;
  let total = metadataSize(v);
  if (Number.isSafeInteger(v.fileBytes) && v.fileBytes >= 0)
    return total + v.fileBytes;
  if (v.refs?.length) {
    const d = await db();
    for (const id of v.refs) total += (await d.get("files", id))?.size || 0;
  }
  return total;
}
const enc = new TextEncoder(),
  dec = new TextDecoder(),
  rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
const bytes = (a) => Uint8Array.from(atob(a), (c) => c.charCodeAt(0));
function b64(u) {
  let s = "";
  for (let i = 0; i < u.length; i += 24576)
    s += btoa(String.fromCharCode(...u.subarray(i, i + 24576)));
  return s;
}
const db = () =>
  openDB(databaseName, 2, {
    upgrade(d) {
      for (const store of ["vault", "files"])
        if (!d.objectStoreNames.contains(store)) d.createObjectStore(store);
    },
  });
export const loadVault = async () => (await db()).get("vault", "active");
async function write(v, expected, files = new Map(), remove = []) {
  const d = await db(),
    tx = d.transaction(["vault", "files"], "readwrite"),
    vault = tx.objectStore("vault"),
    store = tx.objectStore("files"),
    old = await vault.get("active");
  if (old?.rev !== expected) {
    tx.abort();
    await tx.done.catch(() => {});
    throw Error("Vault changed in another window. Reload to continue.");
  }
  const ops = [vault.put(v, "active")];
  for (const [id, blob] of files) ops.push(store.put(blob, id));
  for (const id of remove) ops.push(store.delete(id));
  await Promise.all([...ops, tx.done]);
}
async function derive(pass, salt) {
  const input = await crypto.subtle.importKey(
    "raw",
    enc.encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: bytes(salt), iterations: 600000, hash: "SHA-256" },
    input,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
const rawKey = (data) =>
  crypto.subtle.importKey("raw", bytes(data), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
async function seal(key, value, label) {
  const iv = rnd(12);
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode("brain-v1/" + label) },
    key,
    enc.encode(JSON.stringify(value)),
  );
  return { iv: b64(iv), data: b64(new Uint8Array(data)) };
}
async function open(key, v, label) {
  const out = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: bytes(v.iv),
      additionalData: enc.encode("brain-v1/" + label),
    },
    key,
    bytes(v.data),
  );
  return JSON.parse(dec.decode(out));
}
export const recoveryCode = () =>
  Array.from(rnd(24), (x) => x.toString(16).padStart(2, "0"))
    .join("")
    .match(/.{6}/g)
    .join("-");
const normalize = (s) => s.replace(/[\s-]/g, "").toLowerCase();
export async function prepare(pass, code, state) {
  const salt = b64(rnd(16)),
    rs = b64(rnd(16)),
    keys = [b64(rnd(32)), b64(rnd(32))];
  const v = {
    format: "digital-brain-1",
    rev: crypto.randomUUID(),
    salt,
    rs,
    key: await seal(await derive(pass, salt), keys, "owner"),
    rescue: await seal(await derive(normalize(code), rs), keys, "rescue"),
    main: await seal(await rawKey(keys[0]), state, "main"),
    hidden: await seal(await rawKey(keys[1]), [], "hidden"),
  };
  return v;
}
export async function unlock(v, pass, privateMode = false) {
  const keys = await ownerKeys(v, pass);
  return unlockWithKeys(v, keys, privateMode);
}
export async function ownerKeys(v, pass) {
  return open(await derive(pass, v.salt), v.key, "owner");
}
export async function unlockWithKeys(v, keys, privateMode) {
  const key = await rawKey(keys[0]),
    key2 = privateMode ? await rawKey(keys[1]) : null;
  const state = await open(key, v.main, "main");
  if (key2) state.items.push(...(await open(key2, v.hidden, "hidden")));
  return { v, key, key2, state };
}
export async function restore(v, code, newPass) {
  if (v?.format !== "digital-brain-1") throw Error("Invalid backup");
  const keys = await open(
    await derive(normalize(code), v.rs),
    v.rescue,
    "rescue",
  );
  const salt = b64(rnd(16)),
    copy = {
      ...v,
      salt,
      rev: crypto.randomUUID(),
      key: await seal(await derive(newPass, salt), keys, "owner"),
    };
  const session = await unlock(copy, newPass, true);
  if (
    !Array.isArray(session.state.items) ||
    session.state.items.some((i) => !i.id || !i.title)
  )
    throw Error("Invalid data");
  const visible = await open(session.key, copy.main, "main");
  if (visible.preferences) {
    visible.preferences.cloud = false;
    visible.preferences.autoMail = false;
    visible.preferences.autoPhotos=false;
    delete visible.preferences.syncFile;
    delete visible.preferences.autoSaveMail;
    copy.main = await seal(session.key, visible, "main");
  }
  return copy;
}
export async function install(v, files = new Map()) {
  v.fileBytes = [...files.values()].reduce((sum, x) => sum + x.size, 0);
  await write(v, undefined, files);
}
export async function save(s, state, plan = "free") {
  const privateItems = state.items.filter((i) => i.secret);
  if (!s.key2 && privateItems.length)
    throw Error("Unlock protected memories first");
  const files = new Map();
  const items = [];
  for (const i of state.items) {
    if (!i.file) {
      items.push(i);
      continue;
    }
    const { file, ...entry } = i;
    const key = b64(rnd(32)),
      iv = rnd(12),
      id = crypto.randomUUID();
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: enc.encode("brain-file/" + id) },
      await rawKey(key),
      await file.arrayBuffer(),
    );
    files.set(id, new Blob([encrypted]));
    items.push({ ...entry, asset: { key, id, iv: b64(iv) } });
  }
  const kept = new Set(items.map((i) => i.asset?.id));
  const remove = s.state.items
    .map((i) => i.asset?.id)
    .filter((id) => id && !kept.has(id));
  const refs = [
    ...(s.v.refs || []).filter((id) => !remove.includes(id)),
    ...files.keys(),
  ];
  state = { ...state, items };
  const visible = items.filter((i) => !i.secret);
  const main = await seal(s.key, { ...state, items: visible }, "main");
  const hidden = s.key2
    ? await seal(
        s.key2,
        items.filter((i) => i.secret),
        "hidden",
      )
    : s.v.hidden;
  const v = { ...s.v, main, hidden, refs, rev: crypto.randomUUID() };
  const previous = await storageBytes(s.v);
  const d = await db();
  let fileBytes = previous - metadataSize(s.v);
  for (const id of remove) fileBytes -= (await d.get("files", id))?.size || 0;
  for (const file of files.values()) fileBytes += file.size;
  v.fileBytes = fileBytes;
  checkGrowth(metadataSize(v) + fileBytes, previous, plan);
  await write(v, s.v.rev, files, remove);
  return { ...s, v, state };
}
export const replaceVault = (v, rev) => write(v, rev);

async function decryptFile(i, blob) {
  const { key, id, iv } = i.asset;
  const clear = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: bytes(iv),
      additionalData: enc.encode("brain-file/" + id),
    },
    await rawKey(key),
    await blob.arrayBuffer(),
  );
  return new Blob([clear], { type: i.mime });
}
export async function original(i) {
  if (i.url) return (await fetch(i.url)).blob();
  if (!i.asset)
    return new Blob([i.title + "\n" + i.text], { type: "text/plain" });
  return decryptFile(i, await (await db()).get("files", i.asset.id));
}
function size(n) {
  const a = new Uint8Array(4);
  new DataView(a.buffer).setUint32(0, n);
  return a;
}
// Assemble only explicitly selected entries with a fresh recovery key. No owner grants or vault-wide settings.
export async function legacyPackage(entries,recipient,instructions,code){
 if(!entries.length||!recipient.trim()||!code)throw Error("Choose a recipient and memories.")
 const items=entries.map(({id,title,kind,time,asset,text,tags,folder,mime,name,secret})=>({
   id,title,kind,time,asset,text,tags,folder,mime,name,secret:!!secret,account:"",suggested:""
 }))
 items.unshift({id:crypto.randomUUID(),title:"For "+recipient.trim(),text:instructions,time:Date.now(),kind:"Note",tags:[],folder:"Personal",account:""})
 const state={items:items.filter(x=>!x.secret),accounts:[],rules:{},links:[],dismissed:[]}
 const pass=recoveryCode()
 const v=await prepare(pass,code,state)
 const unlocked=await unlock(v,pass,true)
 v.hidden=await seal(unlocked.key2,items.filter(x=>x.secret),"hidden")
 v.refs=[...new Set(items.filter(x=>x.asset).map(x=>x.asset.id))]
 const meta=enc.encode(JSON.stringify(v)),parts=["BRN1",size(meta.length),meta],d=await db()
 for(const id of v.refs){
   const attachment=await d.get("files",id)
   if(!attachment)throw Error("Missing original")
   parts.push(size(attachment.size),attachment)
 }
 return new Blob(parts,{type:"application/octet-stream"})
}
export async function archive(v) {
  const d = await db();
  if ((await loadVault())?.rev !== v.rev)
    throw Error("Reload your vault to back up.");
  return encodeSnapshot(v,id=>d.get("files",id));
}
async function encodeSnapshot(v,getFile) {
  const meta = enc.encode(JSON.stringify(v)),
    parts = ["BRN1", size(meta.length), meta];
  for (const id of v.refs || []) {
    const file = await getFile(id);
    if (!file) throw Error("Missing file in backup.");
    parts.push(size(file.size), file);
  }
  return new Blob(parts, { type: "application/octet-stream" });
}
export function recoverFile(file, code, pass) {
  return readSnapshot(file, async (input) => {
    const v = await restore(input, code, pass);
    return unlock(v, pass, true);
  });
}
// A disposable vault, never installed into the user's database.
export async function recoveryProbe() {
  const code=recoveryCode(), note={id:crypto.randomUUID(),kind:'Note',title:crypto.randomUUID()};
  const v=await prepare(recoveryCode(),code,{items:[note]});
  return {body:await encodeSnapshot(v),async verify(file){
    const {session}=await recoverFile(file,code,recoveryCode());
    const items=session.state.items;
    if(items.length!==1||items[0].id!==note.id||items[0].title!==note.title) throw Error('Unexpected sample');
  }};
}
// This record is local to the installation. Neither the tokens nor the consent flag are archived.
export async function backupGrant(session,value) {
  const id='backup/'+session.v.salt, d=await db();
  if(value===undefined){
    const record=await d.get('vault',id);
    return record?open(session.key,record,id):null;
  }
  if(value===null)return d.delete('vault',id);
  return d.put('vault',await seal(session.key,value,id),id);
}
export async function incoming(file, local) {
  if (!local.key2) throw Error("Private unlock required.");
  const { files, session } = await readSnapshot(file, async (remote) => {
    if (remote.format !== "digital-brain-1" || remote.rs !== local.v.rs)
      throw Error("Different vault.");
    const state = await open(local.key, remote.main, "main");
    state.items.push(...(await open(local.key2, remote.hidden, "hidden")));
    return { v: remote, state };
  });
  const ids = new Set([
    ...local.state.items.map((x) => x.id),
    ...(local.state.removed || []),
  ]);
  const origins = new Set(
    [
      ...local.state.items.map((x) => x.origin),
      ...(local.state.preferences?.skip || []),
    ].filter(Boolean),
  );
  const items = [];
  for (const row of session.state.items) {
    if (!row.id || ids.has(row.id) || (row.origin && origins.has(row.origin)))
      continue;
    const { asset, ...copy } = row;
    if (asset) copy.file = await decryptFile(row, files.get(asset.id));
    items.push(copy);
    ids.add(row.id);
    if (row.origin) origins.add(row.origin);
  }
  return items;
}
async function readSnapshot(file, authorize) {
  let n = 4;
  if ((await file.slice(0, n).text()) !== "BRN1")
    throw Error("Not a brain backup");
  async function section(limit) {
    const length = new DataView(
      await file.slice(n, n + 4).arrayBuffer(),
    ).getUint32(0);
    n += 4;
    if (!length || length > limit || n + length > file.size)
      throw Error("Invalid record");
    const record = file.slice(n, n + length);
    n += length;
    return record;
  }
  const input = JSON.parse(await (await section(85000000)).text());
  const session = await authorize(input),
    v = session.v;
  const references = new Map(
    session.state.items.filter((i) => i.asset).map((i) => [i.asset.id, i]),
  );
  const files = new Map();
  for (const id of v.refs || []) {
    if (files.has(id) || !references.has(id)) throw Error("Unexpected asset");
    const blob = await section(11000000);
    await decryptFile(references.get(id), blob);
    files.set(id, blob);
  }
  if (files.size !== references.size || n !== file.size)
    throw Error("Incomplete backup");
  return { v, files, session };
}

// OAuth grants never enter an exported vault or a synchronized snapshot.
export async function localGrants(session){
 if(!session?.key)return []
 const key='grants/'+session.v.salt
 const value=await (await db()).get("vault",key)
 return value?await open(session.key,value,key):[]
}
export async function saveGrants(session,grants){
 const key='grants/'+session.v.salt
 const sealed=await seal(session.key,grants,key)
 const d=await db()
 if(!grants.length)await d.delete('vault',key)
 else await d.put('vault',sealed,key)
}
