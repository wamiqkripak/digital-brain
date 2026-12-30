import React, { useEffect, useState, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Brain,
  House,
  LibraryBig,
  Layers3,
  Settings,
  Search,
  Mic,
  Plus,
  LockKeyhole,
  ArrowUpRight,
  X,
  ArrowRight,
  ChevronRight,
  ShieldCheck,
  AudioLines,
  ArrowLeft,
  LayoutGrid,
  Inbox,
  GitFork,
  FolderOpen,
  ScanLine,
  Check,
  EyeOff,
  Upload,
  Orbit,
} from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { App as NativeApp } from "@capacitor/app";
import { loadVault, save } from "./vault";
import { sample, search, kinds, risk, countLinks } from "./model";
import { ingest, stopOCR, messages } from "./files";
import {dictate,stopVoice} from './voice'
import BrainMap from "./Map";
import Auth, { Wordmark } from "./Auth";
import { Library, Review, Results, icons, labels, reviews } from "./Library";
import { Sheet, Detail, Editor, Add, Settings as Preferences } from "./Details";
import "./style.css";
import { PenLine,Sparkles, Network, MessageCircle } from "lucide-react";
import { Connect, gallery } from "./Connect";
import { forgetGoogle } from "./google";
import { historyFiles } from "./history";
import {Refine} from "./Recall"
import {narrow} from "./model"
import {signingIn} from "./accounts"
import "./v4.css"
import { useSync } from "./sync";
import { semantic, indexLocal } from "./intelligence";
import "./v2.css";
const tabs = [
  ["Map", Orbit],
  ["Library", LibraryBig],
  ["Review", Layers3],
  ["Settings", Settings],
];
const titleMap = {
  add: "Add memory",
  note: "New note",
  detail: "Memory",
  edit: "Edit memory",
  settings: "Your brain",
  connections: "Connections",
  import: "Review import",
};
const blank = () => ({ state: sample(), demo: true });
import { usePlan } from "./Plans";
import {acceptLogin,activeAccount,selectAccount} from "./accounts"
import {localGrants} from "./vault"
import CloudBackup from "./CloudBackup"
import {forgetSupabase,useCloudSync} from "./cloudSync"
import Studio,{ActionBar} from "./Studio"
import {briefing} from "./discovery"
import {spaceId} from "./spaces"
function App() {
  const plan = usePlan();
  const [tool,changeTool]=useState(''),[minute,clock]=useState(Date.now())
  const [replayDate,setReplayDate]=useState('')
  const launch=(v,date='')=>{setReplayDate(date);changeTool(v);show('studio')}
  useEffect(()=>{const t=setInterval(()=>clock(Date.now()),60000);return()=>clearInterval(t)},[])
 const [draft,setDraft]=useState("")
  const [session, setSession] = useState(null),
    [stored, remember] = useState(null),
    [auth, setAuth] = useState("wait"),
    [page, setPage] = useState("Map"),
    [full, expand] = useState(false),
    [q, type] = useState(""),
    [filter, filterBy] = useState("All"),
    [modal, show] = useState(""),
    [id, select] = useState(""),
    [focus, hover] = useState(""),
    [msg, flash] = useState(""),
    [busy, working] = useState(""),
    [ready, stage] = useState([]),
    [voice, listening] = useState(false),
    [pending, queue] = useState(null),
    [after, newAfter] = useState(""),
    [sampleError, showError] = useState("");
  const input = useRef(),
    file = useRef(),
    timer = useRef(),
    guard = useRef(0),
    saving = useRef(false),
    back = useRef();
  const s = session?.state,
    demo = session?.demo,
    privateOn = !!session?.key2;
  const all = useMemo(
    () => (s ? [...s.items].sort((a, b) => b.time - a.time) : []),
    [s],
  );
  const [section, setSection] = useState("hub"),
    [aiStatus, aiLabel] = useState(""),
    [byMeaning, meaning] = useState(false),
    [aiHits, hits] = useState(null);
  const indexing = useRef(null);
  const hasIndex = all.some((x) => x.ai);
  const [feedback,refine]=useState({skip:[],like:null})
  useEffect(()=>{refine({skip:[],like:null})},[q,privateOn,session])
  const rawResults = useMemo(
    () =>
      byMeaning && aiHits?.all === all && aiHits.query === q
        ? aiHits.list
        : search(all, q),
    [all, q, byMeaning, aiHits],
  );
  const items=useMemo(()=>q.trim()?narrow(rawResults,feedback):rawResults,[rawResults,q,feedback])
  useEffect(()=>{
   if(!session||demo||busy||auth||modal)return
   function paste(e){
    if(e.target.closest?.("textarea,input,[contenteditable=true]"))return
    const files=Array.from(e.clipboardData?.files||[])
    if(files.length){e.preventDefault();importFiles(files);return}
    const words=e.clipboardData?.getData('text/plain')?.trim()
    if(words){e.preventDefault();select("");setDraft(words.slice(0,250000));show("note")}
   }
   function drop(e){e.preventDefault();if(e.dataTransfer.files.length)importFiles(Array.from(e.dataTransfer.files))}
   function over(e){e.preventDefault()}
   function receive(e){
    if(e.source!==window||e.origin!==location.origin||e.data?.type!=="brain-v4-capture")return
    const {text,image,site}=e.data
    if(typeof text!=="string"||typeof image!=="string"||!image.startsWith('data:image/jpeg;base64,')||image.length>13000000)return
    const name=String(site).slice(0,64)
    const chat=new File([text.slice(0,200000)],"Conversation.txt",{type:"text/plain"})
    chat.brainSource={title:name+" conversation",provider:name};chat.forcePrivate=true
    const pic=new File([Uint8Array.from(atob(image.split(',')[1]),c=>c.charCodeAt(0))],"Chat image.jpg",{type:"image/jpeg"})
    pic.forcePrivate=true;pic.screenCapture=true;pic.chatName=name+" conversation"
    importFiles(text?[chat,pic]:[pic])
   }
   const listeners={paste,drop,dragover:over,message:receive}
   for(const [k,fn] of Object.entries(listeners))window.addEventListener(k,fn)
   document.body.dataset.receive="yes"
   return ()=>{delete document.body.dataset.receive;for(const [k,fn] of Object.entries(listeners))window.removeEventListener(k,fn)}
  },[session,auth,modal,busy])
  useEffect(() => {
    if (!hasIndex || !byMeaning || !q.trim()) {
      hits(null);
      return;
    }
    let live = true;
    const t = setTimeout(
      () =>
        semantic(all, q)
          .then((list) => {
            if (live) hits({ list, all, query: q });
          })
          .catch(() => {
            if (live) {
              meaning(false);
              toast("AI search unavailable. Showing exact results.");
            }
          }),
      380,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [all, q, byMeaning, hasIndex]);
  useSync(session, toast, !auth && !busy && !modal, commit);
  useCloudSync(session,commit,!auth&&!modal&&!busy);
  function connections(target = "hub") {
    setSection(target);
    show("connections");
  }
  async function index() {
    if (!session || demo || indexing.current) return;
    const controller = new AbortController();
    indexing.current = controller;
    try {
      const result = await indexLocal(
        s.items,
        (t) => {
          if (!controller.signal.aborted) aiLabel(t);
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      await commit({ ...s, items: result }, "AI index saved locally", true);
      meaning(true);
    } catch (e) {
      if (!controller.signal.aborted) {
        console.warn(e.name);
        toast("Could not index on this device. Try a smaller library.");
      }
    } finally {
      if (indexing.current === controller) {
        indexing.current = null;
        aiLabel("");
      }
    }
  }
  const reviewCount = useMemo(() => (s ? reviews(s).length : 0), [s]);
  const current = s?.items.find((x) => x.id === id);
  const searching = q.trim().length > 0;
  function toast(m) {
    flash(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => flash(""), 4500);
  }
  function close() {
    setDraft("")
    indexing.current?.abort();
    indexing.current = null;
    aiLabel("");
    show("");
    select("");
    stage([]);
    queue(null);
  }
  function reset() {
    close();
    setPage("Map");
    type("");
    filterBy("All");
    hover("");
    expand(false);
    working("");
    listening(false);
    flash("");
    newAfter("");
  }
  function start(next = "") {
    close();
    newAfter(next);
    setAuth(stored ? "unlock" : "create");
  }
  function lock() {
    stopVoice(true)
    sessionStorage.removeItem("mailCursor");
    forgetGoogle();forgetSupabase();
    hits(null);
    meaning(false);
    guard.current++;
    stopOCR();
    reset();
    setSession(null);
    setAuth("unlock");
    loadVault().then((v) => {
      if (v) remember(v);
    });
  }
  useEffect(() => {
    loadVault()
      .then((v) => {
        if (v) {
          remember(v);
          setAuth("unlock");
        } else {
          setSession(blank());
          setAuth(spaceId?"create":"");
          if (location.hash === "#google") connections();
        }
      })
      .catch(() => {
        setAuth("error");
        showError(
          "Private storage unavailable. Open the app in a normal window with site storage enabled.",
        );
      });
  }, []);
  useEffect(() => {
    if (!session || demo) return;
    let idle, away, deadline;
    const tick = () => {
      clearTimeout(idle);
      idle = setTimeout(lock, 300000);
    };
    const visibility = () => {
      if (document.hidden) {
        const delay=signingIn()?285000:30000
        deadline = Date.now() + delay;
        document.body.classList.add("covered");
        away = setTimeout(lock, delay);
      } else {
        clearTimeout(away);
        if (deadline && Date.now() > deadline) lock();
        document.body.classList.remove("covered");
      }
    };
    tick();
    window.addEventListener("pointerdown", tick);
    window.addEventListener("keydown", tick);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      clearTimeout(idle);
      clearTimeout(away);
      document.body.classList.remove("covered");
      window.removeEventListener("pointerdown", tick);
      window.removeEventListener("keydown", tick);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [session]);
  back.current = () => {
    if (busy) return;
    if (auth) {
      if (auth === "protect" || (session && demo)) {
        setAuth("");
        close();
      } else if (Capacitor.isNativePlatform()) NativeApp.minimizeApp();
      return;
    }
    if (modal) close();
    else if (full) expand(false);
    else if (q) type("");
    else if (page !== "Map") go("Map");
    else if (Capacitor.isNativePlatform()) NativeApp.minimizeApp();
  };
  useEffect(() => {
    const esc = (e) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]"))
        back.current();
      if (
        !document.querySelector("dialog[open]") &&
        (e.metaKey || e.ctrlKey) &&
        e.key === "k"
      ) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", esc);
    if (Capacitor.getPlatform() === "android")
      NativeApp.addListener("backButton", () => back.current());
    return () => window.removeEventListener("keydown", esc);
  }, []);
  function go(v, k = "All") {
    close();
    expand(false);
    if (v === "Settings") {
      show("settings");
      return;
    }
    setPage(v);
    filterBy(k);
    type("");
    hover("");
    document.querySelector(".main")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }
  function open(x, edit = false) {
    hover("");
    select(x.id);
    show(edit === true ? "edit" : "detail");
  }
  async function commit(next, notice, done = false, base = session) {
    if (saving.current) return;
    saving.current = true;
    const gen = guard.current;
    try {
      if (!base.demo && JSON.stringify(next).length > 48000000)
        throw Error("Preview capacity reached. Use a smaller file.");
      const updated = base.demo
        ? { ...base, state: next }
        : await save(base, next, plan);
      if (gen !== guard.current) return;
      setSession(updated);
      if (!base.demo) remember(updated.v);
      if (!base.demo && Capacitor.getPlatform() === "android") {
        const ids = next.items
          .filter((i) => i.origin?.startsWith("gallery:") && i.file)
          .map((i) => i.origin.split(":")[1]);
        if (ids.length) gallery.acknowledge({ ids }).catch(() => {});
      }
      if (done) close();
      toast(notice);return true;
    } catch (e) {
      toast(
        e.message?.includes("Vault changed") || e.message?.includes("capacity")
          ? e.message
          : "Could not save. Check available space or reload.",
      );
    } finally {
      saving.current = false;
    }
  }
  function ask(next) {
    queue(next);
    setAuth("protect");
  }
  function privateAccess() {
    if (demo) {
      start();
      return;
    }
    if (privateOn) {
      close();
      setSession({
        ...session,
        key2: null,
        state: { ...s, items: s.items.filter((x) => !x.secret) },
      });
      type("");
      toast("Private memories hidden");
      return;
    }
    close();
    setAuth("protect");
  }
  async function enter(next, privateMode) {
 if(!next.demo){
 const cycle=guard.current
 let grants=[]
 try{await acceptLogin(next);grants=await localGrants(next)}catch{toast('Reconnect Google in Connections.')}
 if(guard.current!==cycle)return
 if(!activeAccount())selectAccount(grants[0])
 }
    if (privateMode && pending) {
      const before = new Set(s.items.map((i) => i.id));
      const copy = {
        ...pending,
        items: [
          ...pending.items,
          ...next.state.items.filter((i) => i.secret && !before.has(i.id)),
        ],
      };
      setSession(next);
      setAuth("");
      await commit(copy, "Saved privately", true, next);
      return;
    }
    remember(next.v);
    setSession(next);
    setAuth("");
    close();
    if (!privateMode) {
      reset();
      if (after) show(after);
    } else {
      if (search(next.state.items, q).length && q) navigator.vibrate?.(50);
      toast("Private search unlocked");
    }
  }
  async function pickFiles(e) {
    const chosen = [...e.target.files];
    e.target.value = "";
    return importFiles(chosen);
  }
  async function importFiles(chosen, provider) {
    if (!session || demo) return;
    show("add");
    if (!chosen.length) return;
    if (
      chosen.length > 200 ||
      chosen.reduce((a, f) => a + f.size, 0) > 300 * 1024 * 1024
    ) {
      toast("Choose up to 200 files or 300 MB per batch.");
      return;
    }
    const gen = guard.current,
      rows = [];
    try {
      working("Preparing files…");
      const expanded = [];
      for (const f of chosen) {
        expanded.push(
          ...(provider || /\.(jsonl?|zip)$/i.test(f.name)
            ? await historyFiles(f, provider || "Auto-detect")
            : await messages(f)),
        );
        if (expanded.length > 200)
          throw Error("Choose at most 200 items per batch.");
      }
      for (const [n, f] of expanded.entries()) {
        if (guard.current !== gen) return;
        const progress = (t) => {
          if (gen === guard.current)
            working(n + 1 + " / " + expanded.length + " · " + t);
        };
        progress("Reading a local copy…");
        const row = await ingest(f, s, progress);
        rows.push(row);
      }
      if (gen === guard.current) {
        stage(rows);
        show("import");
      }
    } catch (ex) {
      if (guard.current === gen) {
        if (import.meta.env.DEV) console.warn(ex.name);
        toast(
          ex.message?.startsWith("Choose")
            ? ex.message
            : "Could not read that file (" +
                ex.name +
                "). Try an unlocked PDF or another file.",
        );
      }
    } finally {
      await stopOCR();
      if (guard.current === gen) working("");
    }
  }
  function finishImport() {
    const included = ready.filter((x) => !x.excluded);
    if (!included.length) return;
    const skip = ready
      .filter((x) => x.excluded && x.origin?.startsWith("gmail:"))
      .map((x) => x.origin);
    const next = {
      ...s,
      preferences: {
        ...s.preferences,
        skip: [...new Set([...(s.preferences?.skip || []), ...skip])],
      },
      items: [...included, ...s.items],
    };
    if (included.some((x) => x.secret) && !privateOn) {
      ask(next);
      return;
    }
    commit(
      next,
      "Saved " +
        included.length +
        (included.length === 1 ? " memory" : " memories"),
      true,
    );
  }
  async function mic() {
    if (voice) {stopVoice();return}
    const gen = guard.current;
    listening(true);
    try {
      await dictate({onState:t=>{if(gen===guard.current)listening(t||false)},onPhrase:words=>{
      if (gen === guard.current) {
        const note=words.match(/^(?:take a note|new note|write (?:a )?note|remember this)[\s,:.-]+(.+)/i)
        if(note&&!demo){select("");setDraft(note[1]);show("note");return}
        const t=words.replace(/^(?:find|search for|show me)\s+/i,"").replace(/[.?!]$/,"").trim()||words
        setPage("Map");
        type(t);
        if (!demo && !privateOn && risk(t)) privateAccess();
        else if (search(all, t).length) navigator.vibrate?.(50);
      }}})
    } catch (e) {
      if (gen === guard.current) {
        input.current?.focus();
        toast(e.message || "No offline speech model. Type instead.");
      }
    } finally {
      if (gen === guard.current) listening(false);
    }
  }
  if (auth === "wait" || auth === "error")
    return (
      <div className="loading">
        <Wordmark />
        {sampleError}
      </div>
    );
  if (auth)
    return (
      <Auth
        key={auth}
        initial={auth}
        stored={stored}
        enter={enter}
        cancel={
          (session && demo) || auth === "protect"
            ? () => {
                setAuth("");
                queue(null);
                if (demo) close();
              }
            : null
        }
        demo={
          !session
            ? () => {
                setSession(blank());
                setAuth("");
                reset();
              }
            : null
        }
      />
    );
  const add = () => (demo ? start("add") : show("add"));
  const settings = () => show("settings");
  const nav = tabs.map(([t, Icon]) => (
    <button
      key={t}
      className={
        (page === t && modal !== "settings") ||
        (modal === "settings" && t === "Settings")
          ? "active"
          : ""
      }
      onClick={() => go(t)}
    >
      <Icon />
      <span>{t}</span>
      {t === "Review" && reviewCount > 0 && <i />}
    </button>
  ));
  const searchBox = (
    <div className="searchBox">
      {hasIndex ? (
        <button
          aria-label="Toggle AI search"
          className={byMeaning ? "aiSwitch active" : "aiSwitch"}
          onClick={() => {
            meaning(!byMeaning);
            toast(byMeaning ? "Exact search" : "Search by meaning");
          }}
        >
          <Sparkles />
        </button>
      ) : (
        <Search />
      )}
      <input
        ref={input}
        type="search"
        aria-label="Search memories"
        value={q}
        placeholder={
          voice
            ? (typeof voice==="string"?voice:"Listening…")
            : byMeaning && hasIndex
              ? "Search by meaning"
              : "Search your memories"
        }
        onChange={(e) => {
          type(e.target.value);
          if (page === "Review") setPage("Map");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            input.current.blur();
            if (!demo && !privateOn && risk(q)) privateAccess();
            else if (items.length) navigator.vibrate?.(45);
          }
        }}
      />
      {q ? (
        <button
          aria-label="Clear search"
          onClick={() => {
            type("");
            input.current.focus();
          }}
        >
          <X size={18} />
        </button>
      ) : (
        <kbd>Ctrl K</kbd>
      )}
      <button
        className={"mic " + (voice ? "listen" : "")}
        aria-label="Voice search"
        onClick={mic}
      >
        {voice ? <AudioLines /> : <Mic />}
      </button>
    </div>
  );
  const privateBtn = (
    <button
      aria-label={
        demo ? "Sample brain" : privateOn ? "Hide private" : "Private search"
      }
      className={"privacy " + (privateOn ? "on" : "")}
      onClick={privateAccess}
    >
      {privateOn ? <EyeOff /> : <LockKeyhole />}
      {demo ? "Sample brain" : privateOn ? "Hide private" : "Private search"}
    </button>
  );
  const recent = (
    <div className="recent">
      <div className="sectionTop">
        <h2>{searching ? "Search results" : "Recent memories"}</h2>
        {searching ? (
          <small>{items.length} found</small>
        ) : (
          <button className="link" onClick={() => go("Library")}>
            View all <ChevronRight />
          </button>
        )}
      </div>
      {searching&&(items.length>0||feedback.skip.length>0)&&<Refine items={items} state={feedback} onChange={refine} open={open}/>}
      {all.length ? (
        <Results
          items={searching ? items : items.slice(0, 6)}
          {...{ open, focus, setFocus: hover }}
          group={searching}
        />
      ) : (
        <div className="empty">
          <FolderOpen />
          <h3>Add your first memory</h3>
          <p>Save a screenshot, document, email or note.</p>
          <button className="sub" onClick={add}>
            Import or write
          </button>
        </div>
      )}
      {searching && !privateOn && !demo && (
        <button className="link" onClick={privateAccess}>
          <LockKeyhole />
          Search private memories
        </button>
      )}
    </div>
  );
  return (
    <div className={"shell " + (full ? "mapOpen" : "")}>
      <aside>
        <Wordmark />
        <nav>{nav}</nav>
        <div className="sideLabel">Sources</div>
        {kinds.map((k) => {
          const I = icons[k];
          return (
            <button
              key={k}
              className={"source " + k}
              onClick={() => go("Library", k)}
            >
              <I />
              {labels[k]}
              <small>{all.filter((x) => x.kind === k).length}</small>
            </button>
          );
        })}
        <div className="sideEnd">
          {demo ? (
            <button className="primary" onClick={() => start()}>
              Create my brain <ArrowRight />
            </button>
          ) : (
            <button className="sub" onClick={lock}>
              <LockKeyhole /> Lock brain
            </button>
          )}
          <small>
            {demo ? "Exploring sample memories" : "Local encrypted vault"}
          </small>
        </div>
      </aside>
      <main className="main">
        <header>
          <Wordmark />
          <div className="desktopHeading">
            <h1>
              {page === "Map"
                ? "Memory map"
                : page === "Library"
                  ? "All memories"
                  : "Suggestions"}
            </h1>
          </div>
          <div className="row">
            <button
              aria-label="Connections and AI"
              className="hubIcon"
              onClick={() => connections()}
            >
              <Network />
            </button>
            {privateBtn}
            <button
              className="avatar"
              onClick={settings}
              aria-label="Workspace settings"
            >
              {demo ? "D" : <ShieldCheck />}
            </button>
          </div>
        </header>
        {page !== "Review" && searchBox}
        {!full&&page==='Map'&&!searching&&<ActionBar launch={launch} count={briefing(all,s.preferences?.brief,minute).length}/>}
        {voice&&<span role="status" className="voiceLive">{typeof voice==='string'?voice:'Starting microphone…'}</span>}
        {page === "Map" ? (
          <>
            <BrainMap
              plan={plan}
              {...{
                items,
                state: s,
                open,
                full,
                setFull: expand,
                query: q,
                focus,
                setFocus: hover,
              }}
            />
            <div className="summary">
              <div>
                <b>{items.length}</b>
                <span>{searching ? "Matches" : "Memories"}</span>
              </div>
              <i />
              <div>
                <b>{countLinks(items, s.links)}</b>
                <span>Connections</span>
              </div>
              <i />
              <div>
                <b>{new Set(items.map((i) => i.folder)).size}</b>
                <span>Folders</span>
              </div>
            </div>
            {recent}
          </>
        ) : page === "Library" ? (
          <Library {...{ s, items, open, filter, setFilter: filterBy, add }} />
        ) : (
          <Review {...{ s, open, commit }} />
        )}
      </main>
      <section className="deskRight">
        <button className="primary" onClick={add}>
          <Plus /> Add memory
        </button>
        {recent}
        {reviewCount > 0 && (
          <button className="reviewPrompt" onClick={() => go("Review")}>
            <Layers3 />
            <span>
              <strong>Review suggestions</strong>
              <small>{reviewCount} waiting for you</small>
            </span>
            <ChevronRight />
          </button>
        )}
      </section>
      {!demo&&!modal&&!full&&<button className="quickNote" aria-label="Quick note" title="Quick note" onClick={()=>show("note")}><PenLine size={19}/></button>}
      <nav className="dock">
        {nav.slice(0, 2)}
        <button aria-label="Add memory" className="add" onClick={add}>
          <Plus />
        </button>
        {nav.slice(2)}
      </nav>
      <input
        ref={file}
        hidden
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.webp,.pdf,.eml,.mbox,.txt,.md,.csv,.json,.jsonl,.zip,.mp4,.mov,.webm"
        onChange={pickFiles}
      />
      {modal && (
        <Sheet
          title={
            modal==="studio"?(tool||"Explore memories"):modal === "connections"
              ? {
                  hub: "Connections",
                  ai: "AI search",
                  gmail: "Gmail",
                  drive: "Google Drive",
                  chat: "Chat histories",
                  cloud: "Encrypted cloud",
                  gallery: "Photo monitoring",
                  bio: "Biometric unlock",
                  plans: "Membership",
                }[section]
              : titleMap[modal]
          }
          close={() => !busy && close()}
        >
          {modal==="studio"&&<Studio {...{tool,launch,s,open,commit,demo}} items={all} initialPeriod={replayDate} replayPeriod={date=>launch('Memory Replay',date)} start={()=>start()}/>}
          {modal === "connections" && (
            <Connect
              privateAccess={privateAccess}
              plan={plan}
              {...{
                session,
                section,
                setSection,
                start: () => start(),
                commit,
                close,
                open,
                toast,
                index,
                aiStatus,
                onImport: importFiles,
              }}
            />
          )}
          {modal === "settings" && (
            <>
              <button className="portal" onClick={() => connections()}>
                <Network />
                <span>
                  Connections & AI
                  <small>Import, sync, biometrics and membership</small>
                </span>
                <ChevronRight />
              </button>

              <Preferences
                {...{
                  demo,
                  start: () => start(),
                  session,
                  exit: lock,
                  privateAccess,
                  toast,
                }}
              />
            </>
          )}
          {modal === "detail" && current && (
            <Detail
              query={q}
              key={id}
              x={current}
              {...{ s, commit, open, toast, close }}
              edit={() => show("edit")}
            />
          )}
          {(modal === "note" || modal === "edit") && (
            <Editor draft={draft}
              x={current}
              {...{ s, commit, close, ask, unlocked: privateOn || demo }}
            />
          )}
          {modal === "add" && !busy && (
            <>
              <Add
                note={() => show("note")}
                pick={() => file.current.click()}
              />
              <button className="portal" onClick={() => connections("chat")}>
                <MessageCircle />
                <span>
                  Import conversations
                  <small>WhatsApp, AI exports and text transcripts</small>
                </span>
                <ChevronRight />
              </button>
              <button className="link" onClick={() => connections()}>
                See all connections
              </button>
                <div className="captureBox"><MessageCircle/><div>Capture without an export<small>Close this sheet, then paste text or an image onto the map. In Brave, use the Digital Brain extension on a supported chat to review the visible page here.</small></div></div>
            </>
          )}
          {modal === "import" && (
            <>
              <p>
                Check privacy before saving. Mark anything sensitive as private,
                including screenshots that text detection missed.
              </p>
              <div className="sectionTop">
                <button
                  className="link"
                  onClick={() =>
                    stage(ready.map((x) => ({ ...x, secret: true })))
                  }
                >
                  Protect all
                </button>
                <button
                  className="link"
                  onClick={() =>
                    stage(
                      ready.map((x) => ({
                        ...x,
                        excluded: ready.some((y) => !y.excluded),
                      })),
                    )
                  }
                >
                  {ready.some((x) => !x.excluded)
                    ? "Exclude all"
                    : "Include all"}
                </button>
              </div>
              {ready.map((x) => (
                <div
                  className={"importRow " + (x.excluded ? "excluded" : "")}
                  key={x.id}
                >
                  <strong>{x.title}</strong>
                  <small>
                    {x.folder} · {x.warning || x.kind}
                  </small>
                  <div className="sectionTop">
                    <label className="row">
                      <input
                        type="checkbox"
                        checked={x.secret}
                        disabled={risk(x.title + " " + x.text)}
                        onChange={() =>
                          stage(
                            ready.map((y) =>
                              y === x ? { ...x, secret: !x.secret } : y,
                            ),
                          )
                        }
                      />
                      Private
                    </label>
                    <button
                      className="link"
                      onClick={() =>
                        stage(
                          ready.map((y) =>
                            y === x ? { ...x, excluded: !x.excluded } : y,
                          ),
                        )
                      }
                    >
                      {x.excluded ? "Include" : "Exclude"}
                    </button>
                  </div>
                </div>
              ))}
              <button
                className="primary saveImport"
                disabled={saving.current || !ready.some((x) => !x.excluded)}
                onClick={finishImport}
              >
                Save {ready.filter((x) => !x.excluded).length}{" "}
                {ready.filter((x) => !x.excluded).length === 1
                  ? "memory"
                  : "memories"}
              </button>
            </>
          )}
          {busy && (
            <div className="empty">
              <ScanLine />
              <p>{busy}</p>
              <button
                className="sub"
                onClick={() => {
                  guard.current++;
                  stopOCR();
                  working("");
                  close();
                }}
              >
                Cancel import
              </button>
            </div>
          )}
          {msg && (
            <div className="message" role="status">
              {msg}
            </div>
          )}
        </Sheet>
      )}
      {!modal && msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </div>
  );
}
function Entry(){
 useEffect(()=>{
  if(!Capacitor.isNativePlatform())return
  let stopped=false,handle
  function receive(event){
   if(stopped||!event?.url)return
   const u=new URL(event.url)
   if(u.protocol!=='com.digitalbrain.app:'||u.host!=='auth'||u.pathname!=='/callback'||!localStorage.getItem('brain-backup-pkce'))return
   const code=u.searchParams.get('code')
   if(!code||!/^[a-zA-Z0-9_-]{20,160}$/.test(code))return
   stopped=true
   location.replace('/?backup=check&code='+encodeURIComponent(code))
  }
  import('@capacitor/app').then(async({App})=>{
   if(stopped)return
   handle=await App.addListener('appUrlOpen',receive)
   if(stopped){handle.remove();return}
   if(!new URLSearchParams(location.search).has('code'))receive(await App.getLaunchUrl())
  })
  return()=>{stopped=true;handle?.remove()}
 },[])
 const [check,setCheck]=useState(()=>new URLSearchParams(location.search).get('backup')==='check')
 if(!check)return <App/>
 return <main className="backupEntry"><div>
 <img src="/mark.svg" width="40" height="40" alt=""/> Digital Brain
 <h1>Sign in to Digital Brain</h1>
 <CloudBackup onContinue={()=>{history.replaceState(null,'',location.pathname+(spaceId?'?space='+spaceId:''));setCheck(false)}}/>
 <p>The test replaces one encrypted sample in your account. Its temporary recovery code stays in memory. No personal notes or files are uploaded.</p>
 </div></main>
}
createRoot(document.getElementById("root")).render(<Entry />);
