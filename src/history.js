import { unzipSync } from "fflate";
export const providers = [
  "Auto-detect",
  "WhatsApp",
  "ChatGPT",
  "Claude",
  "Gemini",
  "Antigravity",
  "Codex",
  "Copilot",
  "Grok",
  "DeepSeek",
  "Perplexity",
  "Mistral",
  "Meta AI",
  "Other AI",
];
const clean = (s) =>
  String(s || "")
    .replace(/\u0000/g, "")
    .trim();
function body(v, depth = 0) {
  if (depth > 6 || !v) return "";
  if (typeof v === "string") return clean(v);
  if (Array.isArray(v))
    return v
      .map((x) => body(x, depth + 1))
      .filter(Boolean)
      .join("\n");
  if (
    typeof v !== "object" ||
    /tool|thinking|reasoning|system|metadata|context/.test(v.type || "")
  )
    return "";
  return body(
    v.text ||
      v.parts ||
      v.content ||
      v.message ||
      v.answer ||
      v.response ||
      v.value,
    depth + 1,
  );
}
function transcript(messages) {
  return messages
    .map((m) => {
      if (typeof m === "string") return m;
      let role =
        m?.author?.role ||
        m?.sender?.name ||
        m?.sender ||
        m?.role ||
        m?.type ||
        "Message";
      if (
        !m ||
        /^(tool|system|developer|thinking|analysis|metadata)$/i.test(role)
      )
        return "";
      const t = body(m);
      return t ? String(role) + ": " + t : "";
    })
    .filter(Boolean)
    .join("\n\n");
}
function activeBranch(c) {
  const nodes = c.mapping,
    visited = new Set(),
    rows = [];
  let id = c.current_node;
  if (!id || !nodes[id])
    return Object.values(nodes)
      .map((n) => n.message)
      .filter(Boolean);
  while (id && Object.hasOwn(nodes, id) && !visited.has(id)) {
    visited.add(id);
    const n = nodes[id];
    if (n.message) rows.push(n.message);
    id = n.parent;
  }
  return rows.reverse();
}
export function parseConversations(
  input,
  provider = "Auto-detect",
  name = "Chat",
) {
  const auto = provider === "Auto-detect",
    raw = clean(input.replace(/^\uFEFF/, ""));
  const output = [];
  const push = (title, text, guess, date) => {
    const source = auto ? guess : provider;
    if (!text?.trim()) return;
    const ts =
      typeof date === "number"
        ? date * (date < 1e12 ? 1000 : 1)
        : Date.parse(date);
    for (let n = 0; n < text.length; n += 120000) {
      if (output.length >= 200)
        throw Error(
          "Choose a smaller history export. Limit 200 conversations per batch.",
        );
      output.push({
        title:
          clean(title || name).slice(0, 120) +
          (text.length > 120000 ? " · " + (1 + n / 120000) : ""),
        text: text.slice(n, n + 120000),
        provider: source,
        sourceTime: Number.isFinite(ts) ? ts : null,
      });
    }
  };
  if (/^\s*[\[{]/.test(raw) && !/^\[\d{1,4}[/.–-]/.test(raw)) {
    let json;
    try {
      json = JSON.parse(raw);
    } catch {
      try {
        const records = raw
          .split(/\r?\n/)
          .filter(Boolean)
          .map((line) => JSON.parse(line));
        const rows = records.flatMap((r) =>
          r.type === "response_item"
            ? [r.payload]
            : r.type === "user" || r.type === "assistant"
              ? [r.message]
              : r.role
                ? [r]
                : [],
        );
        push(
          name,
          transcript(rows),
          records.some((r) => r.type === "response_item") ? "Codex" : "Claude",
        );
      } catch {
        throw Error(
          "Choose a supported conversation JSON, JSONL or chat transcript.",
        );
      }
      return output;
    }
    let conversations =
      json.conversations ||
      json.chats ||
      json.threads ||
      json.data?.conversations ||
      json;
    if (!Array.isArray(conversations)) conversations = [conversations];
    if (
      conversations.length &&
      conversations.every((m) => m?.role || m?.author?.role)
    )
      conversations = [{ messages: conversations }];
    for (const c of conversations) {
      if (!c || typeof c !== "object") continue;
      const date =
        c.created_at || c.create_time || c.time || c.timestamp || c.updatedAt;
      let title = c.name || c.title || c.subject || name;
      if (c.mapping)
        push(
          title,
          transcript(activeBranch(c)),
          /deepseek/i.test(name) ? "DeepSeek" : "ChatGPT",
          date,
        );
      else if (c.chat_messages)
        push(title, transcript(c.chat_messages), "Claude", date);
      else if (
        c.header === "Gemini Apps" ||
        c.products?.includes("Gemini Apps")
      )
        push(
          title,
          [c.title, ...(c.subtitles || []).map((s) => s.name)].join("\n"),
          "Gemini",
          date,
        );
      else if (c.messages || c.turns || c.entries || c.history || c.parts) {
        let rows = c.messages || c.turns || c.entries || c.history || c.parts;
        if (!Array.isArray(rows)) rows = Object.values(rows);
        push(
          title,
          transcript(
            rows.map((m) =>
              m?.prompt
                ? "You: " +
                  body(m.prompt) +
                  "\n\nAssistant: " +
                  body(m.response || m.answer)
                : m,
            ),
          ),
          providers.find((p) => name.toLowerCase().includes(p.toLowerCase())) ||
            "Other AI",
          date,
        );
      } else if (c.prompt || c.query)
        push(
          title,
          "You: " +
            body(c.prompt || c.query) +
            "\n\nAssistant: " +
            body(c.response || c.answer),
          "Other AI",
          date,
        );
    }
  } else {
    const chat =
      provider === "WhatsApp" ||
      /whatsapp|_chat/i.test(name) ||
      /^\[?\d{1,4}[-/.]\d+[-/.]\d+.*?\d+:\d+.*?[:\-]/m.test(raw);
    if (chat) {
      const lines = raw
        .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
        .split(/\r?\n/);
      let chunk = [],
        last = "",
        part = 1;
      const flush = () => {
        if (chunk.length)
          push(
            name + " · " + (last || "Chat") + " · " + part++,
            chunk.join("\n"),
            "WhatsApp",
          );
        chunk = [];
      };
      for (const line of lines) {
        const date = line.match(/^\[?(\d{1,4}[-/.]\d+[-/.]\d+)/)?.[1];
        if ((date && last && date !== last) || chunk.length > 250) flush();
        if (date) last = date;
        chunk.push(line);
      }
      flush();
    } else
      push(
        name,
        raw,
        providers.find((p) => name.toLowerCase().includes(p.toLowerCase())) ||
          "Other AI",
      );
  }
  return output;
}
export async function historyFiles(file, provider) {
  if (file.size > 64 * 1024 * 1024)
    throw Error("Choose an export smaller than 64 MB.");
  const result = [];
  async function add(name, data) {
    const raw = new TextDecoder().decode(data);
    const label = name
      .split(/[\\/]/)
      .pop()
      .replace(/\.\w+$/, "");
    for (const entry of parseConversations(raw, provider, label)) {
      if (result.length >= 200)
        throw Error("Choose an export with up to 200 conversations.");
      const transcriptFile = new File(
        [entry.text],
        entry.title.replace(/[\\/:*?"<>|]/g, "_") + ".txt",
        { type: "text/plain" },
      );
      transcriptFile.brainSource = entry;
      result.push(transcriptFile);
    }
  }
  if (/\.zip$/i.test(file.name)) {
    let total = 0,
      num = 0;
    const bytes=new Uint8Array(await file.arrayBuffer())
    const entries = unzipSync(bytes, {
      filter: (f) => {
        if (
          !/(^|\/)(conversations(?:[-_]\d+)?\.json|_chat\.txt|whatsapp[^/]*\.txt|myactivity\.json|chats\.json|[^/]+\.jsonl)$/i.test(
            f.name,
          )
        )
          return false;
        total += f.originalSize;
        if (total > 64 * 1024 * 1024 || ++num > 200)
          throw Error("Choose a smaller archive.");
        return true;
      },
    });
    const refs=new Map()
    for(const [name,buf] of Object.entries(entries)){
      const before=result.length
      await add(name,buf)
      const raw=new TextDecoder().decode(buf)
      const matches=raw.match(/file[-_][\w-]{5,}|[^\s"/\\<>]+\.(?:png|jpe?g|webp)\b/gi)||[]
      for(const key of matches)refs.set(key.toLowerCase(),result.length===before+1?result[before]?.brainSource?.title:null)
    }
    const media=unzipSync(bytes,{filter:f=>{
      const base=f.name.split('/').pop().toLowerCase()
      if(!/\.(png|webp|jpe?g)$/.test(base)||f.originalSize>10*1024*1024||!f.originalSize)return false
      const id=base.match(/file[-_][\w-]{5,}/)?.[0]
      if(!refs.has(base)&&!refs.has(id))return false
      total+=f.originalSize
      if(total>64*1024*1024||++num>200)throw Error("Choose a smaller chat archive.")
      return true
    }})
    for(const [path,buf] of Object.entries(media)){
      const base=path.split('/').pop().toLowerCase()
      const type=base.endsWith('.png')?'image/png':base.endsWith('.webp')?'image/webp':'image/jpeg'
      const image=new File([buf],base,{type})
      image.chatName=refs.get(base)||refs.get(base.match(/file[-_][\w-]{5,}/)?.[0])||"Chat images"
      image.forcePrivate=true
      result.push(image)
    }
  } else await add(file.name, new Uint8Array(await file.arrayBuffer()));
  if (!result.length)
    throw Error(
      "Choose an exported chat file, not account settings. Plain text and Markdown also work.",
    );
  return result;
}
