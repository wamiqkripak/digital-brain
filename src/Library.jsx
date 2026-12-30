import React, { useState, useEffect, useRef } from "react";
import { original } from "./vault";
import {
  Mail,
  MessageCircle,
  Film,
  Image as Pic,
  FileText,
  StickyNote,
  ChevronRight,
  Check,
  FolderOpen,
  Search,
  Link2,
  LockKeyhole,
  Tags,
  ArrowRight,
  Star,
  CheckCheck,
  Inbox,
  X,
  UserRound,
} from "lucide-react";
import { folders, kinds, pair, suggestions } from "./model";
export const icons = {
  Photo: Pic,
  Email: Mail,
  Document: FileText,
  Note: StickyNote,
  Chat: MessageCircle,
  Video: Film,
};
export const labels = {
  Photo: "Photos",
  Email: "Emails",
  Document: "Documents",
  Note: "Notes",
  Chat: "Chats",
  Video: "Videos",
};
export function relative(t) {
  const m = Math.max(0, Math.floor((Date.now() - t) / 60000));
  return m < 1
    ? "Just now"
    : m < 60
      ? m + "m ago"
      : m < 1440
        ? Math.floor(m / 60) + "h ago"
        : m < 2880
          ? "Yesterday"
          : new Date(t).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
            });
}
function Photo({ x }) {
  const ref = useRef(),
    [url, set] = useState(""),
    [error, fail] = useState(false);
  useEffect(() => {
    let src,
      live = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        original(x)
          .then((blob) => {
            if (!live) return;
            src = URL.createObjectURL(blob);
            set(src);
          })
          .catch(() => fail(true));
      },
      { rootMargin: "150px" },
    );
    io.observe(ref.current);
    return () => {
      live = false;
      io.disconnect();
      if (src) URL.revokeObjectURL(src);
    };
  }, [x.asset.id]);
  return (
    <div ref={ref} className="asset">
      {error ? (
        "Unavailable"
      ) : url ? (
        <img alt="" decoding="async" src={url} onError={() => fail(true)} />
      ) : (
        <Pic size={20} />
      )}
    </div>
  );
}
export function Thumb({ x, big }) {
  let Icon = icons[x.kind] || FileText;
  return (
    <div
      className={"thumb " + x.kind + " " + (x.art || "") + (big ? " big" : "")}
    >
      {x.kind === "Photo" && x.asset ? (
        <Photo x={x} key={x.asset.id} />
      ) : x.kind === "Photo" && x.url ? (
        <img src={x.url} alt="" />
      ) : x.art === "mountain" ? (
        <svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={"sky" + x.id + big} x2="0" y2="1">
              <stop stopColor="#908ce7" />
              <stop offset=".6" stopColor="#ffac91" />
              <stop offset="1" stopColor="#f35d94" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill={"url(#sky" + x.id + big + ")"} />
          <circle cx="108" cy="42" r="17" fill="#ffe9b3" />
          <path
            d="M0 75L38 53 48 55 79 26 106 55 122 57 160 81V110H0"
            fill="#65639d"
          />
          <path d="M60 44L79 26 97 46 82 38 80 41 72 37" fill="#ffdfdb" />
          <path
            d="M0 64L30 73 60 78 100 70 132 55 160 49V110H0"
            fill="#433875"
          />
          <path d="M0 78L25 76 65 90 112 84 160 68V110H0" fill="#282052" />
          <path d="M0 97L45 88 92 97 160 89V110H0" fill="#171631" />
          <g fill="#1d1332">
            <path d="M42 39v52h14V52L48 31 47 18 46 31Z" />
            {[42, 52, 62, 72].map((y, i) => (
              <path
                key={y}
                d={
                  "M" +
                  (34 - i * 3) +
                  " " +
                  y +
                  " Q47 " +
                  (y - 6) +
                  " 47 " +
                  (y - 13) +
                  " Q50 " +
                  (y - 5) +
                  " " +
                  (62 + i * 3) +
                  " " +
                  y +
                  "Z"
                }
              />
            ))}
          </g>
        </svg>
      ) : x.art === "grid" || x.art === "prism" ? null : x.kind === "Email" ? (
        <svg viewBox="0 0 32 24">
          <path fill="#4285F4" d="M0 5v17q0 2 2 2h5V8z" />
          <path fill="#34A853" d="M25 8v16h5q2 0 2-2V5z" />
          <path
            fill="#EA4335"
            d="M0 4Q0-2 6 1L16 9 26 1Q32-2 32 4V8L16 19 0 8z"
          />
          <path fill="#FBBC04" d="M25 2L27 1Q32-2 32 4V8L25 13Z" />
        </svg>
      ) : (
        <Icon />
      )}
    </div>
  );
}
export function Row({ x, open, focus, setFocus }) {
  return (
    <button
      className={"memory " + (focus === x.id ? "active" : "")}
      onClick={() => open(x)}
      onMouseEnter={() => setFocus?.(x.id)}
      onMouseLeave={() => setFocus?.("")}
    >
      <Thumb x={x} />
      <span className="grow">
        <strong>
          {x.secret && <LockKeyhole size={13} />} {x.title}
        </strong>
        <small>
          {x.kind} <b>·</b> {relative(x.time)}
        </small>
      </span>
      {x.star && <Star className="star" size={16} />}
      <ChevronRight size={16} />
    </button>
  );
}
export function Results({ items, open, group, focus, setFocus }) {
  const [limit, more] = useState(60);
  const visible = items.slice(0, limit);
  const accounts = group
    ? [...new Set(visible.map((x) => x.account || "Unassigned"))]
    : ["All"];
  return items.length ? (
    <>
      {accounts.map((a) => (
        <React.Fragment key={a}>
          {group && <div className="eyebrow">{a}</div>}
          {visible
            .filter((x) => !group || (x.account || "Unassigned") === a)
            .map((x) => (
              <Row key={x.id} {...{ x, open, focus, setFocus }} />
            ))}
        </React.Fragment>
      ))}
      {limit < items.length && (
        <button className="link" onClick={() => more(limit + 60)}>
          Show more · {items.length - limit} remaining
        </button>
      )}
    </>
  ) : (
    <div className="empty">
      <Search />
      <h3>No memories found</h3>Try a different word or add a memory.
    </div>
  );
}
import {Albums} from "./Recall"
export function Library({ s, items, open, filter, setFilter, add }) {
  const [space, choose] = useState("All accounts"),
    [folder, pick] = useState("All folders");
  const selected = items.filter(
    (i) =>
      (filter === "All" ||
        filter === i.kind ||
        (filter === "Starred" && i.star)) &&
      (space === "All accounts" || space === (i.account || "Unassigned")) &&
      (folder === "All folders" || i.folder === folder),
  );
  return (
    <section className="page">
      <div className="sectionTop">
        <h1>Library</h1>
        <button className="link" onClick={add}>
          + Add memory
        </button>
      </div>
        <Albums items={items.filter(x=>space==="All accounts"||space===(x.account||"Unassigned"))} folder={folder} pick={value=>{pick(value);setFilter(value==="All folders"?"All":"Photo")}}/>
      <div className="chips">
        {["All", ...kinds, "Starred"].map((k) => (
          <button
            key={k}
            onClick={() => setFilter(k)}
            className={filter === k ? "chosen" : ""}
          >
            {labels[k] || k}
          </button>
        ))}
      </div>
      <div className="filters">
        {[
          [
            "Account",
            space,
            choose,
            [
              "All accounts",
              ...new Set([
                ...s.accounts,
                ...s.items.map((i) => i.account).filter(Boolean),
              ]),
              "Unassigned",
            ],
          ],
          ["Folder", folder, pick, ["All folders", ...folders]],
        ].map(([title, v, fn, opt]) => (
          <label key={title}>
            {title}
            <select value={v} onChange={(e) => fn(e.target.value)}>
              {opt.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="eyebrow">
        {selected.length} {selected.length === 1 ? "memory" : "memories"}
      </div>
      <Results items={selected} open={open} />
    </section>
  );
}
export function reviews(s) {
  return [
    ...s.items
      .filter((i) => i.review)
      .map((a) => ({ a, type: "Folder", id: "f" + a.id })),
    ...s.items
      .filter((i) => i.suggested && !i.account)
      .map((a) => ({ a, type: "Account", id: "a" + a.id })),
    ...suggestions(s).map((i) => ({ ...i, type: "Connection" })),
  ];
}
export function Review({ s, open, commit }) {
  const [chosen, select] = useState([]),
    rows = reviews(s);
  function doReview(rs, yes) {
    const next = structuredClone(s);
    for (const { a, b, id, type } of rs) {
      const x = next.items.find((i) => i.id === a.id);
      if (type === "Connection") next[yes ? "links" : "dismissed"].push(id);
      if (type === "Folder") {
        if (!yes) {
          open(a, true);
          return;
        }
        x.review = false;
      }
      if (type === "Account") {
        if (yes) {
          x.account = x.suggested;
          if (!x.secret && !next.accounts.includes(x.account))
            next.accounts.push(x.account);
        }
        x.suggested = "";
      }
    }
    commit(next, yes ? "Approved" : "Dismissed");
    select([]);
  }
  return (
    <section className="page">
      <h1>Review</h1>
      <p>
        Only exact file matches connect automatically. Review suggestions before
        they change your map.
      </p>
      {rows.length ? (
        <>
          <div className="sectionTop">
            <button
              className="link"
              onClick={() =>
                select(
                  chosen.length === rows.length ? [] : rows.map((r) => r.id),
                )
              }
            >
              {chosen.length === rows.length ? "Clear selection" : "Select all"}
            </button>
            <button
              className="sub"
              disabled={!chosen.length}
              onClick={() =>
                doReview(
                  rows.filter((r) => chosen.includes(r.id)),
                  true,
                )
              }
            >
              <CheckCheck /> Approve {chosen.length || ""}
            </button>
          </div>
          {rows.map((r) => (
            <article className="review" key={r.id}>
              <label className="row">
                <input
                  type="checkbox"
                  checked={chosen.includes(r.id)}
                  onChange={() =>
                    select(
                      chosen.includes(r.id)
                        ? chosen.filter((id) => id !== r.id)
                        : [...chosen, r.id],
                    )
                  }
                />
                {r.type} ·{" "}
                {r.b
                  ? "Shared tag “" + r.t + "”"
                  : r.type === "Account"
                    ? r.a.suggested
                    : r.a.folder}
              </label>
              <Row x={r.a} open={open} />
              {r.b && (
                <>
                  <div className="dotted">
                    <Link2 />
                  </div>
                  <Row x={r.b} open={open} />
                </>
              )}
              <div className="actions">
                <button className="sub" onClick={() => doReview([r], false)}>
                  {r.type === "Folder" ? "Change folder" : "Dismiss"}
                </button>
                <button
                  className="sub accent"
                  onClick={() => doReview([r], true)}
                >
                  <Check />
                  Approve
                </button>
              </div>
            </article>
          ))}
        </>
      ) : (
        <div className="empty">
          <Inbox />
          <h3>All caught up</h3>New suggestions will appear here.
        </div>
      )}
    </section>
  );
}
