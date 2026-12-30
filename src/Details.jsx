import React, { useState } from "react";
import {
  X,
  Check,
  Star,
  ArrowRight,
  Pencil,
  Trash2,
  Copy,
  Share2,
  LockKeyhole,
  ShieldCheck,
  Download,
  Folder,
  FileUp,
  Link2,
  Plus,
  StickyNote,
  ChevronRight,
  FileText,
  Settings2,
  KeyRound,
  Brain,
  LogOut,
} from "lucide-react";
import { Thumb, Row } from "./Library";
import { related, folders, tagsOf, classify, pair, risk } from "./model";
import { offer } from "./files";
import { archive, original } from "./vault";
export function Sheet({ title, close, children }) {
  const ref = React.useRef();
  React.useLayoutEffect(()=>{if(ref.current)ref.current.scrollTop=0},[title])
  React.useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialogbody" key={title}>
        <div className="sectionTop">
          <h2>{title}</h2>
          <button className="iconBtn" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
import {dictate,stopVoice} from "./voice"
import {Mic as VoiceIcon,Square as StopIcon} from "lucide-react"
export function Editor({ x, s, commit, unlocked, close, ask,draft="" }) {
 const [speech,phase]=useState(""),[issue,alertVoice]=useState("")
 React.useEffect(()=>()=>stopVoice(true),[])
 async function record(){
 if(speech){stopVoice();return}
 alertVoice('')
 try{await dictate({continuous:true,onState:phase,onPhrase:value=>{
 setText(old=>(old?old+'\n':'')+value)
 setTitle(old=>old||value.slice(0,55))
 }})}catch(e){phase("");alertVoice(e.message)}
 }
  const [title, setTitle] = useState(x?.title || draft.slice(0,55)),
    [text, setText] = useState(x?.text || draft),
    [tags, tag] = useState(x?.tags.join(", ") || ""),
    [folder, move] = useState(x?.folder || ""),
    [account, assign] = useState(x?.account || ""),
    [priv, hide] = useState(x?.secret || false);
  const guess = classify(title + " " + text, s.rules);
  const protect = priv || risk(title + " " + text + " " + tags);
  function submit(e) {
    e.preventDefault();
    if (!title.trim()) return;
    const next = { ...s, rules: { ...s.rules } },
      chosen = folder || guess.folder;
    const row = {
      ...guess,
      id: crypto.randomUUID(),
      time: Date.now(),
      kind: "Note",
      ...x,
      title: title.trim(),
      text,
      account: account.trim(),
      tags: tags ? tagsOf(tags) : guess.tags,
      folder: chosen,
      review: !folder && guess.review,
      secret: protect,
      suggested: "",
    };
    if (row.account && !row.secret && !next.accounts.includes(row.account))
      next.accounts = [...next.accounts, row.account];
    if (folder && row.sig && !protect && row.sig !== "Other")
      next.rules[row.sig] = folder;
    next.items = x
      ? s.items.map((i) => (i.id === x.id ? row : i))
      : [row, ...s.items];
    if (protect && !unlocked) {
      ask(next);
      return;
    }
    commit(next, "Memory saved", true);
  }
  return (
    <form onSubmit={submit}>
      <label>
        Title
        <input
          autoFocus
          required
          maxLength={110}
          placeholder="What do you want to remember?"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      {!x?.asset&&<><button type="button" className={"voiceNote sub "+(speech?"listening":"")} onClick={record}>{speech?<StopIcon size={17}/>:<VoiceIcon size={17}/>}{speech?"Stop dictation":"Dictate a note"}</button><small role="status">{issue||speech||"Transcribes locally during pauses. Up to 3 minutes per recording."}</small></>}
      <label>
        {x?.asset || x?.url ? "Searchable text" : "Note"}
        <textarea
          maxLength={250000}
          rows={5}
          value={text}
          placeholder="Write a thought or paste text…"
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="filters">
        <label>
          Folder
          <select value={folder} onChange={(e) => move(e.target.value)}>
            <option value="">Auto · {guess.folder}</option>
            {folders.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <label>
          Account
          <input
            value={account}
            maxLength={80}
            list="spaces"
            placeholder="Unassigned"
            onChange={(e) => assign(e.target.value)}
          />
          <datalist id="spaces">
            {s.accounts.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </datalist>
        </label>
      </div>
      <label>
        Tags
        <input
          value={tags}
          onChange={(e) => tag(e.target.value)}
          placeholder={guess.tags.join(", ") || "Travel, Ideas"}
        />
      </label>
      <label className="row">
        <input
          type="checkbox"
          checked={protect}
          disabled={risk(title + " " + text + " " + tags)}
          onChange={(e) => hide(e.target.checked)}
        />
        Private memory
      </label>
      {protect && !unlocked && (
        <small>Confirm your passphrase to save privately.</small>
      )}
      <button className="primary" disabled={!title.trim()||!!speech}>
        <Check />
        Save memory
      </button>
    </form>
  );
}
export function Detail({ x, s, commit, open, edit, toast, close, query }) {
  const [confirm, confirmSet] = useState(false),
    [connecting, connect] = useState(false),
    [term, setTerm] = useState("");
  const linked = s.items.filter((i) => related(x, i, s));
  const change = (id, disconnect) =>
    commit(
      {
        ...s,
        links: disconnect ? s.links.filter((l) => l !== id) : [...s.links, id],
      },
      disconnect ? "Disconnected" : "Connected",
    );
  async function send() {
    try {
      const blob = await original(x);
      await offer(blob, x.name || x.title + ".txt", true);
    } catch {
      toast("Sharing stopped. No changes made.");
    }
  }
  function remove() {
    const keep = (id) => !id.split(":").includes(x.id);
    commit(
      {
        ...s,
        items: s.items.filter((i) => i.id !== x.id),
        removed: [...(s.removed || []), x.id],
        preferences: x.origin
          ? {
              ...s.preferences,
              skip: [...(s.preferences?.skip || []), x.origin],
            }
          : s.preferences,
        links: s.links.filter(keep),
        dismissed: s.dismissed.filter(keep),
      },
      "Removed from this brain",
      true,
    );
  }
  return (
    <>
      {!x.compact&&x.kind === "Photo" && <Thumb x={x} big />}
      {!x.compact&&x.kind === "Video" && <VideoPreview x={x} query={query} />}
      {x.provider && (
        <small>
          {x.provider} ·{" "}
          {x.sourceTime
            ? new Date(x.sourceTime).toLocaleDateString()
            : "Imported chat"}
        </small>
      )}
      <div className="sectionTop">
        <h2 className="itemTitle">{x.title}</h2>
        <button
          className="iconBtn"
          aria-label="Star memory"
          onClick={() =>
            commit(
              {
                ...s,
                items: s.items.map((i) =>
                  i === x ? { ...i, star: !i.star } : i,
                ),
              },
              x.star ? "Removed star" : "Starred",
            )
          }
        >
          <Star className={x.star ? "star" : ""} />
        </button>
      </div>
      <small>
        {x.kind} · {x.folder} · {x.account || "Unassigned"} ·{" "}
        {new Date(x.time).toLocaleDateString()}
      </small>
      {x.warning && <p>{x.warning}</p>}
      <div className="taglist">
        {x.tags.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      {x.compact&&<a className="sub" target="_blank" rel="noreferrer noopener" href={x.origin.startsWith('gmail:')?'https://mail.google.com/mail/u/?authuser='+encodeURIComponent(x.account)+'#all/'+encodeURIComponent(x.origin.split(':').pop()):'https://drive.google.com/open?id='+encodeURIComponent(x.origin.split(':')[1])+'&authuser='+encodeURIComponent(x.account)}>Open original in Google ↗</a>}
      {x.text && <div className="extract">{x.text}</div>}
      <div className="actions">
        {x.text && (
          <button
            className="sub"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(x.text);
                toast("Copied to clipboard");
              } catch {
                toast("Select the text above and copy it manually.");
              }
            }}
          >
            <Copy /> Copy
          </button>
        )}
        {!x.compact&&<button className="sub" onClick={send}>
          <Share2 /> {navigator.share ? "Share" : "Export"}
        </button>}
        <button className="sub" onClick={edit}>
          <Pencil /> Edit
        </button>
      </div>
      <div className="sectionTop">
        <h3>Related memories</h3>
        <button className="link" onClick={() => connect(!connecting)}>
          {connecting ? "Done" : "+ Connect"}
        </button>
      </div>
      {connecting ? (
        <>
          <input
            aria-label="Find a memory to connect"
            placeholder="Find a memory to connect"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
          {s.items
            .filter(
              (i) =>
                i.id !== x.id &&
                !linked.includes(i) &&
                i.title.toLowerCase().includes(term.toLowerCase()),
            )
            .slice(0, 15)
            .map((i) => (
              <Row
                key={i.id}
                x={i}
                open={() => {
                  change(pair(i.id, x.id), false);
                  connect(false);
                }}
              />
            ))}
        </>
      ) : linked.length ? (
        linked.map((i) => (
          <div className="row" key={i.id}>
            <Row x={i} open={open} />
            {x.hash && x.hash === i.hash ? (
              <small>Exact</small>
            ) : (
              <button
                aria-label="Disconnect"
                onClick={() => change(pair(i.id, x.id), true)}
              >
                <X size={16} />
              </button>
            )}
          </div>
        ))
      ) : (
        <small>Connect a memory or approve a suggestion in Review.</small>
      )}
      {confirm ? (
        <div className="warning">
          <p>
            Delete this copy from Digital Brain? Original files and previous
            backups stay unchanged.
          </p>
          <div className="actions">
            <button className="sub" onClick={() => confirmSet(false)}>
              Cancel
            </button>
            <button className="sub danger" onClick={remove}>
              Delete copy
            </button>
          </div>
        </div>
      ) : (
        <button className="link danger delete" onClick={() => confirmSet(true)}>
          <Trash2 /> Delete memory
        </button>
      )}
    </>
  );
}
export function Add({ note, pick }) {
  return (
    <>
      <p>Import a local copy. Your originals stay untouched.</p>
      <button className="option" onClick={note}>
        <StickyNote />
        <span>
          Write a note<small>Capture a thought or paste text</small>
        </span>
        <ChevronRight />
      </button>
      <button className="option" onClick={pick}>
        <FileUp />
        <span>
          Import files
          <small>
            Photos, video clips, PDF, Gmail MBOX, EML, TXT, CSV or Markdown
          </small>
        </span>
        <ChevronRight />
      </button>
      <small>
        Up to 200 items per batch and 10 MB per item. Gmail exports support MBOX
        files up to 64 MB. Email is imported as a snapshot. English image text
        is scanned locally.
      </small>
    </>
  );
}
export function Settings({ demo, start, session, exit, privateAccess, toast }) {
  async function backup() {
    try {
      await offer(
        await archive(session.v),
        "Digital-Brain-" + new Date().toISOString().slice(0, 10) + ".brain",
      );
    } catch {
      toast("Backup cancelled or unavailable.");
    }
  }
  return (
    <>
      <div className="info">
        <ShieldCheck />
        <div>
          <h3>{demo ? "Sample workspace" : "Encrypted on this device"}</h3>
          <p>
            {demo
              ? "Explore with fictional memories. Changes here reset when you leave."
              : "Local vault. Manage automatic Drive snapshots in Connections. Keep an independent backup."}
          </p>
        </div>
      </div>
      {demo ? (
        <button className="primary" onClick={start}>
          Create my private brain <ArrowRight />
        </button>
      ) : (
        <>
          <button className="option" onClick={privateAccess}>
            <LockKeyhole />
            <span>
              {session.key2
                ? "Hide private memories"
                : "Include private memories"}
              <small>
                Re-authentication required to reveal protected items
              </small>
            </span>
            <ChevronRight />
          </button>
          <button className="option" onClick={backup}>
            <Download />
            <span>
              Export encrypted backup
              <small>
                Save the .brain file separately from your recovery code
              </small>
            </span>
            <ChevronRight />
          </button>
          <button className="option" onClick={exit}>
            <LogOut />
            <span>
              Lock now<small>Also locks after five minutes of inactivity</small>
            </span>
          </button>
        </>
      )}
      <h3>Digital Brain · v2</h3>
      <p>
        Use test data only. Automated privacy detection can miss sensitive
        content. Review imports before saving. External services require
        separate setup and consent.
      </p>
      <small>Offline AI · English OCR · Encrypted storage</small>
    </>
  );
}
function VideoPreview({ x, query }) {
  const [url, setUrl] = useState(""),
    [moment, setMoment] = useState(null),
    [scene, seek] = useState(query || ""),
    [finding, searching] = useState(false),
    [error, showError] = useState("");
  const jump = (t) => {
    if (ref.current) ref.current.currentTime = t;
  };
  async function match() {
    if (!scene.trim() || finding) return;
    searching(true);
    showError("");
    try {
      const t = await (await import("./intelligence")).bestFrame(x, scene);
      setMoment(t);
      jump(t);
    } catch {
      showError("Scene search is unavailable. Choose a frame below.");
    } finally {
      searching(false);
    }
  }
  const ref = React.useRef();
  React.useEffect(() => {
    let live = true,
      src;
    original(x)
      .then((blob) => {
        if (live) {
          src = URL.createObjectURL(blob);
          setUrl(src);
        }
      })
      .catch(() => {});
    if (query && x.ai?.frames)
      import("./intelligence")
        .then((m) => m.bestFrame(x, query))
        .then((t) => {
          if (live) setMoment(t);
        })
        .catch(() => {});
    return () => {
      live = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [x.id, query]);
  return (
    <>
      {url && (
        <video ref={ref} className="clip" controls playsInline src={url} />
      )}
      {x.ai?.frames && (
        <section className="storyboard">
          <h3>Find a scene</h3>
          <div className="sceneBar">
            <input
              value={scene}
              onChange={(e) => {
                seek(e.target.value);
                setMoment(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") match();
              }}
              aria-label="Describe a scene"
              placeholder="A sunset over water"
            />
            <button
              className="sub"
              onClick={match}
              disabled={!url || !scene.trim() || finding}
            >
              {finding ? "Looking…" : "Find"}
            </button>
          </div>
          <div className="filmstrip">
            {x.ai.frames.map((f, i) => (
              <button
                className={moment === f.at ? "nearest" : ""}
                aria-label={"Preview scene " + (i + 1)}
                key={i}
                onClick={() => jump(f.at)}
              >
                <img src={f.thumb} alt="" />
                <span>{f.at.toFixed(1)}s</span>
              </button>
            ))}
          </div>
          {moment != null && (
            <button className="link" onClick={() => jump(moment)}>
              Jump to closest frame · {moment.toFixed(1)}s
            </button>
          )}
          <small>
            {error ||
              "Visual estimates from sampled frames. Brief scenes can be missed."}
          </small>
        </section>
      )}
      {x.ai?.unavailable && (
        <p>Frame analysis failed. Check playback support on this device.</p>
      )}
    </>
  );
}
