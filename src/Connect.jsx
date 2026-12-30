import React, { useState, useEffect, useRef } from "react";
import { registerPlugin, Capacitor } from "@capacitor/core";
import {
  Mail,
  HardDrive,
  Cloud,
  LockKeyhole,
  Images,
  Fingerprint,
  Sparkles,
  MessageCircle,
  ArrowUpRight,
  Upload,
  ChevronRight,
  FileUp,
  Check,
  RefreshCw,
  ShieldCheck,
  Layers3,
  Brain,
  Film,
  Folder,
  Trash2,
} from "lucide-react";

import {
  drivePage,
  driveFile,
  mailPage,
  summarize,
  pushSnapshot,
  downloadSnapshot,
  snapshots,
  forgetGoogle,
} from "./google";
import { ownerKeys, unlockWithKeys } from "./vault";
import { providers } from "./history";
import Plans from "./Plans";
import { offer } from "./files";
import {activeAccount} from "./accounts";import {saveGrants} from "./vault";
import AccountsPanel from "./AccountsPanel";import CloudBackup from "./CloudBackup"
import {spaceId} from "./spaces"
import { webGoogle } from "./googleWeb";
import {watchFolder,watched,stopFolder,scanFolder} from './photoFolder'
const android = Capacitor.getPlatform() === "android";
const googleAvailable = android || webGoogle;
export { gallery } from "./sync";
import { gallery } from "./sync";
export const bio = registerPlugin("BrainBio");
export function BioButton({ v, priv, enter, error }) {
  const [enabled, set] = useState(false);
  useEffect(() => {
    if (Capacitor.isNativePlatform())
      bio
        .status()
        .then((r) => set(r.enabled && r.available))
        .catch(() => {});
  }, []);
  if (spaceId||!enabled) return null;
  return (
    <button
      type="button"
      className="sub bio"
      onClick={async () => {
        try {
          const { secret } = await bio.read(),
            { salt, keys } = JSON.parse(secret);
          if (salt !== v.salt) throw Error();
          enter(await unlockWithKeys(v, keys, priv), priv);
        } catch {
          error("Use your passphrase to unlock this vault.");
        }
      }}
    >
      <Fingerprint />
      Unlock with biometrics
    </button>
  );
}
export function RestoreCloud({ pick }) {
  const [list, set] = useState([]),
    [error, msg] = useState("");
  if (!googleAvailable) return null;
  return (
    <>
      <button
        type="button"
        className="link"
        onClick={() =>
          snapshots()
            .then(set)
            .catch((e) => msg(e.message))
        }
      >
        Find encrypted Drive backups
      </button>
      {list.map((x) => (
        <button
          key={x.id}
          className="option"
          type="button"
          onClick={() =>
            downloadSnapshot(x)
              .then(pick)
              .catch(() => msg("Download failed."))
          }
        >
          {new Date(x.modifiedTime).toLocaleString()} ·{" "}
          {(x.size / 1048576).toFixed(1)} MB
        </button>
      ))}
      {error && <small>{error}</small>}
    </>
  );
}
function Action({ icon: Icon, title, caption, onClick, tone = 0, disabled }) {
  return (
    <button
      className={"option connection tone" + tone}
      onClick={onClick}
      disabled={disabled}
    >
      <i>
        <Icon />
      </i>
      <span>
        {title}
        <small>{caption}</small>
      </span>
      <ChevronRight />
    </button>
  );
}
export function Connect({
  privateAccess,
  plan,
  section,
  setSection,
  session,
  start,
  onImport,
  commit,
  close,
  open,
  toast,
  index,
  aiStatus,
}) {
  const { state: s, demo } = session,
    config = s.preferences || {};
  const [cloud, listCloud] = useState([]),
    [mailQuery, setMail] = useState(config.mailQuery || ""),
    [nextPage, page] = useState(""),
    [list, setList] = useState(null),
    [query, type] = useState(""),
    [chosen, choose] = useState([]),
    [provider, select] = useState("Auto-detect"),
    [busy, wait] = useState(""),
    [error, msg] = useState(""),
    [photos, scan] = useState(null),
    [finger, status] = useState(null),
    [pass, change] = useState(""),
    [paste, write] = useState("");
  const picker = useRef(),
    alive = useRef(true);
  const emails = s.items.filter((i) => i.kind === "Email"),
    digest = summarize(emails);
  const locked = demo && section !== "plans";
  async function run(label, fn) {
    if (busy) return;
    wait(label);
    msg("");
    try {
      await fn();
    } catch (e) {
      if (alive.current) msg(e.message || "Unavailable on this device.");
    } finally {
      if (alive.current) wait("");
    }
  }
  function patch(settings) {
    return commit(
      { ...s, preferences: { ...config, ...settings } },
      "Preferences saved",
    );
  }
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    msg("");
    page("");
    choose([]);
    setList(null);
    change("");
    if (demo) return;
    if (!spaceId&&section === "gallery" && android)
      gallery
        .status()
        .then(scan)
        .catch(() => msg("Unable to inspect gallery permissions."));
    if (!spaceId&&section === "bio" && Capacitor.isNativePlatform())
      bio
        .status()
        .then(status)
        .catch(() => {});
  }, [section, demo]);
  async function pull(pageToken = "") {
    const response = await mailPage({
      query: mailQuery,
      page: pageToken,
      known: [...s.items.map((i) => i.origin), ...(config.skip || [])],
    });
    if (!alive.current) return;
    page(response.next);
    sessionStorage.setItem(
      "mailCursor",
      JSON.stringify({ next: response.next, query: mailQuery }),
    );
    if (response.files.length) onImport(response.files);
    else msg("No new supported emails on this page.");
  }
  async function browse(token) {
    const files = await drivePage(query, token);
    setList(files.files);
    page(files.nextPageToken);
    choose([]);
  }
  const history = (
    <>
      <p>
        Import an export you own. Text stays on this device unless you turn on
        encrypted backup.
      </p>
      <label>
        Source
        <select value={provider} onChange={(e) => select(e.target.value)}>
          {providers.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <input
        hidden
        ref={picker}
        type="file"
        accept=".txt,.md,.json,.jsonl,.zip"
        multiple
        onChange={(e) => {
          onImport([...e.target.files], provider);
          e.target.value = "";
        }}
      />
      <button className="primary" onClick={() => picker.current.click()}>
        <Upload />
        Choose an export
      </button>
      <p>
        WhatsApp chat TXT or ZIP, ChatGPT or Claude JSON, Gemini activity JSON,
        Codex or Claude Code JSONL. For Antigravity and other assistants, use a
        Markdown or text transcript. Chat attachments are not imported.
      </p>
      <label>
        Or paste a transcript
        <textarea
          rows={5}
          value={paste}
          onChange={(e) => write(e.target.value)}
          placeholder="Paste the conversation here…"
        />
      </label>
      <button
        className="sub"
        disabled={!paste.trim()}
        onClick={() =>
          onImport(
            [
              new File(
                [paste],
                (provider === "Auto-detect" ? "Conversation" : provider) +
                  ".txt",
              ),
            ],
            provider,
          )
        }
      >
        Review transcript
      </button>
    </>
  );
  let cursor;
  try {
    cursor = JSON.parse(sessionStorage.getItem("mailCursor") || "null");
  } catch {}
  return (
    <div className="connections">
      {section !== "hub" && (
        <button className="link back" onClick={() => setSection("hub")}>
          ‹ All connections
        </button>
      )}
      {section === "hub" ? (
        <>
          <div className="intro">
            <Sparkles />
            <div>
              <h2>Connect your memories</h2>
              {(busy || error) && (
                <div role="status" className="message">
                  {busy || error}
                </div>
              )}
              <p>Choose what your brain can read. You stay in control.</p>
            </div>
          </div>
          <AccountsPanel session={session} start={start} commit={commit} privateAccess={privateAccess}/>
          <Action
            title="Chat histories"
            caption="WhatsApp, ChatGPT, Claude, Gemini and more"
            icon={MessageCircle}
            tone={1}
            onClick={() => setSection("chat")}
          />
          <Action
            title="AI search"
            caption="Understand words, photos and video scenes"
            icon={Brain}
            tone={2}
            onClick={() => setSection("ai")}
          />
          <Action
            title="Gmail"
            caption="Inbox highlights, imports and automatic checks"
            icon={Mail}
            tone={3}
            onClick={() => setSection("gmail")}
          />
          <Action
            title="Google Drive"
            caption="Browse files and manage automatic imports"
            icon={HardDrive}
            tone={4}
            onClick={() => setSection("drive")}
          />
          <Action
            title="Photo monitoring"
            caption={android?'Background discovery on Android':'Choose a local photo folder'}
            icon={Images}
            tone={1}
            onClick={() => setSection("gallery")}
          />
          <Action
            title="Encrypted cloud"
            caption="Device sync, Drive backups and recovery"
            icon={Cloud}
            tone={4}
            onClick={() => setSection("cloud")}
          />
          <Action
            title="Biometric unlock"
            caption="Strong Android biometrics or Apple Face ID"
            icon={Fingerprint}
            tone={2}
            onClick={() => setSection("bio")}
          />
          <Action
            title="Membership"
            caption="Free, Basic, Standard and Premium"
            icon={Layers3}
            tone={5}
            onClick={() => setSection("plans")}
          />
        </>
      ) : spaceId&&['gallery','bio'].includes(section)?<p>This device feature is reserved for the personal vault.</p>:locked ? (
        <>
          <p>
            Sample memories are separate. Create or unlock your own brain to use
            this connection.
          </p>
          <button className="primary" onClick={start}>
            Open personal workspace
          </button>
        </>
      ) : section === "chat" ? (
        history
      ) : section === "ai" ? (
        <>
          <div className="intro">
            <Brain />
            <div>
              <h2>Search by meaning</h2>
              <p>
                Find a boarding pass with “airport” or a beach photo with
                “ocean”. Runs locally.
              </p>
            </div>
          </div>
          <p>
            {s.items.filter((i) => i.ai).length} of {s.items.length} visible
            memories indexed. Images use visual matching. Each video uses 5 to
            12 frames. Open an indexed video to search its scenes. Only unlocked
            memories are processed.
          </p>
          <button
            className="primary"
            onClick={index}
            disabled={!!aiStatus || !s.items.length}
          >
            <Sparkles />
            {aiStatus || "Index visible memories"}
          </button>
          <p>
            Model loading can take time. Keep this window open during indexing.
            Use the sparkle button in Search to switch between meaning and exact
            words. Reindex after edits or new imports.
          </p>
        </>
      ) : section === "gmail" ? (
        <>
          <h3>Inbox highlights</h3>
          <p>
            {emails.length} visible emails · {digest.targets.length} possible
            follow-ups. Local text rules highlight deadlines and requests.
            Verify against the originals.
          </p>
          {digest.targets.map(({ item, line }) => (
            <button className="option" key={item.id} onClick={() => open(item)}>
              <Mail />
              <span>
                {item.title}
                <small>{line}</small>
              </span>
            </button>
          ))}
          {digest.senders.map(([v, n]) => (
            <div className="sender" key={v}>
              {v}
              <b>{n}</b>
            </div>
          ))}
          <p>
            Connect with read-only access. Leave the filter empty for all mail
            including spam and trash. Each manual request reads up to 20
            messages. No deletions propagate from Gmail.
          </p>
          <label>
            Gmail filter
            <input
              placeholder="e.g. -category:promotions"
              value={mailQuery}
              onChange={(e) => {
                page("");
                setMail(e.target.value);
              }}
            />
          </label>
          <button
            className="primary"
            disabled={!googleAvailable || !!busy}
            onClick={() => run("Opening Gmail…", () => pull())}
          >
            Connect and review latest
          </button>
          {cursor?.next && cursor.query === mailQuery && (
            <button
              className="sub"
              disabled={!googleAvailable || !!busy}
              onClick={() => run("Opening more mail…", () => pull(cursor.next))}
            >
              Older messages
            </button>
          )}
          {activeAccount()? <small>Manage automatic imports in Connections. The search above filters manual results.</small>:<> <button
            className="option"
            disabled={!googleAvailable || !!busy}
            onClick={() =>
              run("Updating…", async () => {
                const profile = config.autoMail
                  ? null
                  : await mailPage({ probe: true });
                await patch({
                  autoMail: !config.autoMail,
                  mailQuery,
                  mailAccount: profile?.emailAddress || "",
                  autoSaveMail: false,
                });
              })
            }
          >
            <RefreshCw />
            <span>
              {config.autoMail ? "Stop inbox checks" : "Enable inbox checks"}
              <small>
                Checks the latest 20 every five minutes in private mode. The
                filter is saved when you enable checks.
              </small>
            </span>
          </button>
          {config.autoMail && (
            <button
              className="option"
              disabled={!googleAvailable || !!busy}
              onClick={() => patch({ autoSaveMail: !config.autoSaveMail })}
            >
              <LockKeyhole />
              <span>
                {config.autoSaveMail
                  ? "Switch to review only"
                  : "Auto-save to private memories"}
                <small>
                  {config.mailAccount} ·{" "}
                  {config.autoSaveMail
                    ? "Automatic private import enabled."
                    : "Review only. Tap to save matching emails without another prompt."}
                </small>
              </span>
            </button>
          )}
        </>}</>
      ) : section === "drive" ? (
        <>
          <p>
            Browse supported files with read-only access. Google documents and
            slides import as PDF, spreadsheets as CSV.
          </p>
          <label>
            File name
            <input
              value={query}
              onChange={(e) => type(e.target.value)}
              placeholder="Search Google Drive"
            />
          </label>
          <button
            className="primary"
            disabled={!googleAvailable || !!busy}
            onClick={() => run("Finding files…", () => browse())}
          >
            Connect and browse
          </button>
          {list?.map((f) => (
            <label key={f.id} className="row">
              <input
                type="checkbox"
                checked={chosen.includes(f)}
                onChange={() =>
                  choose(
                    chosen.includes(f)
                      ? chosen.filter((x) => x !== f)
                      : [...chosen, f],
                  )
                }
              />
              {f.name}
            </label>
          ))}
          {list && !list.length && <p>No compatible files on this page.</p>}
          {chosen.length > 0 && (
            <button
              className="sub"
              disabled={!!busy}
              onClick={() =>
                run("Downloading…", async () => {
                  const files = [];
                  for (const f of chosen) {
                    if (!alive.current) return;
                    files.push(await driveFile(f));
                  }
                  if (alive.current) onImport(files);
                })
              }
            >
              Review {chosen.length} selected
            </button>
          )}
          {nextPage && (
            <button
              className="link"
              onClick={() => run("Loading…", () => browse(nextPage))}
            >
              Next page
            </button>
          )}
        </>
      ) : section === "gallery" ? (
        !android?<><p>Import JPG, PNG and WebP from one folder on this device. No subfolders. Files up to 10 MB are checked in batches of three. Originals stay in place.</p>
        <small>Only while this vault is open with Private search on. Saved photos are private. Sensitive and financial filters are imperfect. Locking or reloading stops monitoring.</small>
        {!session.key2?<button className="primary" onClick={privateAccess}>Unlock private search for photos</button>:
          typeof window.showDirectoryPicker!=='function'?<p>Folder monitoring is unavailable here. Use Add memory to select photos.</p>:
          <><button className="primary" disabled={!!busy} onClick={()=>run('Selecting folder…',async()=>{
            const handle=await window.showDirectoryPicker({mode:'read',startIn:'pictures'})
            if(!alive.current)return
            watchFolder(session,handle)
            msg('Folder selected. Scan now or close Connections to start.')
          })}>{watched(session)?'Choose another folder':'Choose photo folder'}</button>
          {watched(session)&&<><small>{watched(session).handle.name} · {watched(session).last}</small>
          <button className="sub" disabled={!!busy} onClick={()=>run('Reading photos…',async()=>{await scanFolder(session,commit,()=>alive.current&&!document.hidden);if(alive.current)msg(watched(session)?.last||'Monitoring stopped')})}>Scan next batch</button>
          <button className="link" disabled={!!busy} onClick={()=>{stopFolder(session);msg('Folder monitoring stopped. Saved photos stay in your vault.')}}>Stop monitoring</button></>}</>}
          <button className="sub" disabled={!!busy} onClick={()=>picker.current.click()}>Review individual photos</button>
          <input type="file" ref={picker} hidden multiple accept="image/jpeg,image/png,image/webp" onChange={e=>{const files=[...e.target.files];e.target.value='';if(files.length)onImport(files)}}/>
        </>:
        <>
        {android&&photos?.enabled&&<button className="sub" onClick={()=>patch({autoPhotos:!config.autoPhotos})}>{config.autoPhotos?"Pause automatic photo imports":"Auto-save new photos in private mode"}</button>}
          <p>
            Android checks for new JPG, PNG and WebP images about every 15
            minutes, subject to OS scheduling. Only permitted media IDs enter
            the local queue. By default you review images. Auto-save runs OCR while private search is unlocked. Photos can include private screenshots.
          </p>
          <button
            className="primary"
            disabled={!android || !!busy}
            onClick={() =>
              run("Updating gallery…", async () =>
                scan(
                  photos?.enabled
                    ? await gallery.disable()
                    : await gallery.enable(),
                ),
              )
            }
          >
            {photos?.enabled
              ? "Stop monitoring and clear queue"
              : "Allow photo monitoring"}
          </button>
          {android&&photos?.enabled&&photos.access&&<button className="sub" disabled={!!busy} onClick={()=>run("Scanning gallery...",async()=>scan(await gallery.history()))}>Include existing photos in the queue</button>}
          {photos?.enabled && (
            <>
              <p>
                {photos.access
                  ? photos.ids.length + " queued. Review up to 12 at a time."
                  : "Photo access revoked."}
              </p>
              {!!photos.ids.length && (
                <button
                  className="link"
                  disabled={!!busy}
                  onClick={() =>
                    run("Skipping…", async () => {
                      await gallery.acknowledge({
                        ids: photos.ids.slice(0, 12),
                      });
                      scan(await gallery.status());
                    })
                  }
                >
                  Skip next {Math.min(photos.ids.length, 12)} photos
                </button>
              )}
              <button
                disabled={!!busy}
                className="sub"
                onClick={() =>
                  run("Checking gallery…", async () =>
                    scan(await gallery.status()),
                  )
                }
              >
                Scan now
              </button>
              {!!photos.ids.length && (
                <button
                  className="primary"
                  disabled={!!busy}
                  onClick={() =>
                    run("Reading photos…", async () => {
                      const files = [];
                      for (const id of photos.ids.slice(0, 12)) {
                        if (!alive.current) return;
                        try {
                          const { data, type } = await gallery.read({ id }),
                            f = new File(
                              [
                                Uint8Array.from(atob(data), (c) =>
                                  c.charCodeAt(0),
                                ),
                              ],
                              "Gallery " + id + "." + type.split("/")[1],
                              { type },
                            );
                          f.ref = "gallery:" + id;
                          files.push(f);
                        } catch {}
                      }
                      if (!files.length)
                        throw Error(
                          "No readable images. Check gallery permissions.",
                        );
                      if (alive.current) onImport(files);
                    })
                  }
                >
                  Review new photos
                </button>
              )}
            </>
          )}
        </>
      ) : section === "cloud" ? (
        <><CloudBackup session={session}/>
          <p>
            Back up now creates a separate encrypted copy in Google Drive. To
            pair devices, restore a backup with your recovery code, then enable
            sync on both. Each device updates its own encrypted copy. New
            memories arrive in private mode. Edits and deletions stay local. Old
            backups remain in Drive.
          </p>
          <button
            className="primary"
            disabled={!googleAvailable || !!busy}
            onClick={() =>
              run("Uploading encrypted vault…", async () =>
                msg(await pushSnapshot(session.v, true)),
              )
            }
          >
            Back up now
          </button>
          <button
            className="option"
            disabled={!googleAvailable || !!busy}
            onClick={() =>
              run("Checking access…", async () => {
                const syncFile = config.cloud
                  ? null
                  : await pushSnapshot(session.v, true, true);
                if (alive.current)
                  await patch({ cloud: !config.cloud, syncFile });
              })
            }
          >
            <Cloud />
            <span>
              {config.cloud
                ? "Disable device sync"
                : "Enable encrypted device sync"}
              <small>
                Uploads while open and unlocked. Uses Drive storage and network
                data.
              </small>
            </span>
          </button>
          <button
            className="link"
            disabled={!googleAvailable || !!busy}
            onClick={() =>
              run("Checking snapshots…", async () =>
                listCloud(await snapshots()),
              )
            }
          >
            List recent snapshots
          </button>
          {cloud.map((x) => (
            <button
              key={x.id}
              className="option"
              onClick={() =>
                run("Retrieving…", async () => {
                  const f = await downloadSnapshot(x);
                  await offer(f, f.name);
                })
              }
            >
              <Cloud />
              {new Date(x.modifiedTime).toLocaleString()} ·{" "}
              {(x.size / 1048576).toFixed(1)} MB
            </button>
          ))}
        </>
      ) : section === "bio" ? (
        <>
          <p>
            Use an enrolled strong biometric to unlock your device-bound key.
            Anyone enrolled on this device may unlock the vault. Keep your
            recovery code separately.
          </p>
          {finger?.enabled ? (
            <button
              className="sub"
              onClick={() =>
                run("Removing key…", async () => {
                  await bio.disable();
                  status(await bio.status());
                })
              }
            >
              Disable biometric unlock
            </button>
          ) : finger?.available ? (
            <>
              <label>
                Confirm passphrase
                <input
                  type="password"
                  value={pass}
                  autoComplete="off"
                  onChange={(e) => change(e.target.value)}
                />
              </label>
              <button
                className="primary"
                disabled={!!busy || !pass}
                onClick={() =>
                  run("Confirm identity…", async () => {
                    const keys = await ownerKeys(session.v, pass).catch(() => {
                      throw Error("Check your passphrase.");
                    });
                    change("");
                    await bio.enroll({
                      secret: JSON.stringify({ keys, salt: session.v.salt }),
                    });
                    status(await bio.status());
                  })
                }
              >
                Enable biometrics
              </button>
            </>
          ) : (
            <small>
              Requires a compatible phone with biometrics enrolled. Passphrase
              unlock remains available.
            </small>
          )}
        </>
      ) : (
        <Plans plan={plan} session={session} />
      )}
      {!locked &&
        (!googleAvailable && ["gmail", "drive", "cloud"].includes(section)) && (
          <p className="hint">
            This connection requires the Android build. Local file imports are
            available here.
          </p>
        )}
      {!locked &&
        googleAvailable &&
        ["gmail", "drive", "cloud"].includes(section) && (
          <>
            <small>
              {webGoogle
                ? "Manage saved accounts in Connections. Locking clears access from memory."
                : "Google authorization is required on this device."}
            </small>
            <button
              className="link"
              onClick={async () => {
                await saveGrants(session,[]);forgetGoogle();
                sessionStorage.removeItem("mailCursor");
                patch({
                  autoMail: false,autoPhotos:false,
                  autoSaveMail: false,
                  cloud: false,
                  syncFile: null,
                });
                msg(
                  "Local connection cleared. Revoke Google permissions in your Google account.",
                );
              }}
            >
              Stop sync and disconnect all Google accounts
            </button>
          </>
        )}
      {section !== "hub" && (busy || error) && (
        <div role="status" className="message">
          {busy || error}
        </div>
      )}
    </div>
  );
}
