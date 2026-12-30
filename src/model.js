export const folders = [
  "Picnic", "School", "Screenshots", "Nature", "Food", "Pets", "People", "Events",
  "Receipts",
  "Documents",
  "Personal",
  "Work",
  "Travel",
  "Ideas",
];
export const kinds = ["Photo", "Email", "Document", "Note", "Chat", "Video"];
export const empty = () => ({
  items: [],
  links: [],
  dismissed: [],
  rules: {},
  accounts: [],
});
export const norm = (t) =>
  String(t || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function tagsOf(text) {
  return [
    ...new Set(
      (text || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ].slice(0, 12);
}
export const risk = (t) =>
  /\b(password|passcode|one.time|backup code|recovery|otp|pin code|two.factor|secret key|passphrase|private key|security code|2fa|credit card|passport|aadhaar|seed phrase|authenticator|verification code)/i.test(
    t,
  );
export function classify(t, rules = {}) {
  const groups = {
    Receipts:
      /receipt|invoice|purchase|subtotal|tax paid|amount paid|total due/i,
    Travel: /boarding|flight|hotel|itinerary|travel|airline|reservation/i,
    Work: /meeting|client|project|design|report|deadline|proposal/i,
    Ideas: /inspiration|brainstorm|ideas?|wishlist/i,
    Personal: /family|birthday|selfie|instagram|snapchat|holiday/i,
    Documents: /contract|document|agreement|\.pdf/i,
  };
  const found = Object.keys(groups).filter((k) => groups[k].test(t));
  const tags = [
    "Instagram",
    "Snapchat",
    "Google",
    "Design",
    "Invoice",
    "Travel",
    "Flight",
    "Meeting",
    "Project",
    "Photography",
    "Music",
    "Subscription",
    "Advertising",
    "Receipt",
  ].filter((k) => t.toLowerCase().includes(k.toLowerCase()));
  const sig = [found[0] || "Other", ...tags.slice(0, 3)].join("|");
  return {
    folder: rules[sig] || found[0] || "Personal",
    tags,
    sig,
    review: !rules[sig] && found.length !== 1,
  };
}
const indexed = new WeakMap();
function lookup(x) {
  if (!indexed.has(x)) {
    const head = norm(
      [x.title, x.folder, x.account, x.tags.join(" ")].join(" "),
    );
    indexed.set(x, {
      head,
      all: head + " " + norm(x.text + " " + (x.name || "")),
    });
  }
  return indexed.get(x);
}
export function countLinks(items, links) {
  const ids = new Set(),
    hashes = new Set();
  let n = 0;
  for (const x of items) {
    ids.add(x.id);
    if (x.hash) {
      if (hashes.has(x.hash)) n++;
      hashes.add(x.hash);
    }
  }
  return (
    n + links.filter((id) => id.split(":").every((v) => ids.has(v))).length
  );
}
function near(a,b){
 if(Math.abs(a.length-b.length)>1||b.length<3)return false
 let i=0
 while(i<Math.min(a.length,b.length)&&a[i]===b[i])i++
 if(a.length!==b.length)return a.length>b.length?a.slice(i+1)===b.slice(i):a.slice(i)===b.slice(i+1)
 return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))
}
export function narrow(items,feedback){
 const skip=new Set(feedback.skip),like=feedback.like
 const rest=items.filter(x=>!skip.has(x.id))
 if(!like)return rest
 const score=x=>(x.kind===like.kind?3:0)+(x.folder===like.folder?4:0)+(x.account&&x.account===like.account?2:0)+x.tags.filter(tag=>like.tags.includes(tag)).length*3
 return rest.sort((a,b)=>score(b)-score(a))
}
export function search(items, q) {
  let words = norm(q)
    .split(" ")
    .filter(
      (w) =>
        w &&
        !/^(find|the|my|me|show|please|i|need|want|a|an|for|from|of|in|that|get|with|it|on|can|you|is|this|and)$/.test(
          w,
        ),
    );
    if (!words.length) words=norm(q).split(" ").filter(Boolean)
    if (!words.length) return items;
  return items
    .map((x) => {
      const { head, all } = lookup(x);
      let matches = 0,
        score = all.includes(words.join(" ")) ? 20 : 0;
      for (let w of words) {
        const stem = w.length > 4 ? w.replace(/s$/, "") : w;
        if (all.includes(stem)) {
          matches++;
          score += head.includes(stem) ? 6 : 3;
        } else if (
          {
            image: "Photo",
            photo: "Photo",
            screenshot: "Photo",
            picture: "Photo",
            gmail: "Email",
            email: "Email",
            pdf: "Document",
            document: "Document",
            note: "Note",
          }[stem] === x.kind
        ) {
          matches++;
          score += 2;
        }
      }
        if(!matches){
          const titleWords=head.split(" ")
          if(words.some(w=>w.length>=4&&titleWords.some(t=>near(w,t))))return {x,score:1}
        }
        return { x, score: matches ? score + matches * 12 : 0 };
    })
    .filter((r) => r.score)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.x);
}
export const pair = (a, b) => [a, b].sort().join(":");
export function related(a, b, s) {
  return (
    a.id !== b.id &&
    ((a.hash && a.hash === b.hash) || s.links.includes(pair(a.id, b.id)))
  );
}
export function suggestions(s) {
  const known = new Set(s.dismissed),
    out = [],
    byTag = new Map();
  for (const i of s.items) {
    for (const t of i.tags.map(norm).filter(Boolean)) {
      const seen = byTag.get(t) || [];
      for (const other of seen.slice(-5)) {
        const id = pair(i.id, other.id);
        if (
          !known.has(id) &&
          !related(i, other, s) &&
          (!other.account || !i.account || i.account === other.account)
        ) {
          known.add(id);
          out.push({ a: i, b: other, id, t });
          if (out.length >= 40) return out;
        }
      }
      seen.push(i);
      byTag.set(t, seen);
    }
  }
  return out;
}
export function sample() {
  const list = [
    [
      "Kyoto in spring",
      "Photo",
      "Travel",
      "Japan,Kyoto,Travel",
      "A quiet evening at the pagoda. Kyoto, Japan.",
      "mountain",
      3,
    ],
    [
      "Studio identity brief",
      "Document",
      "Work",
      "Design,Studio,Brand",
      "Identity direction\n\nCreate a flexible visual identity for an independent design studio. Use expressive typography, bold shapes and a warm palette. Deliver wordmark, icon and brand guide.",
      "paper",
      24,
    ],
    [
      "Your flight to Osaka",
      "Email",
      "Travel",
      "Japan,Flight,Travel",
      "From: Akari Air <hello@example.com>\n\nYour reservation to Osaka is confirmed. Travel notes for Kyoto are attached to your itinerary. Window seat 12A.",
      "",
      78,
    ],
    [
      "Instagram campaign receipt",
      "Email",
      "Receipts",
      "Instagram,Studio,Receipt",
      "From: Studio billing <billing@example.com>\n\nInstagram advertising • Spring launch\nTotal paid $42.00\nCampaign ended on Friday.",
      "",
      200,
    ],
    [
      "Colors after dark",
      "Photo",
      "Ideas",
      "Design,Inspiration",
      "Midnight gradient palette for a new cover design.",
      "prism",
      460,
    ],
    [
      "Japan travel notes",
      "Note",
      "Travel",
      "Japan,Kyoto,Travel",
      "Take the train to Kyoto. Walk through Gion before sunrise. Find the small stationery shop and visit the river.",
      "",
      1500,
    ],
    [
      "Ideas for the next film",
      "Note",
      "Ideas",
      "Studio,Film",
      "Storyboard the first minute using soft morning light and close shots of the artist at work.",
      "",
      3000,
    ],
    [
      "Instagram layout study",
      "Photo",
      "Work",
      "Instagram,Design",
      "Shapes and typography study for the studio.",
      "grid",
      4800,
    ],
    [
      "Annual hosting receipt",
      "Document",
      "Receipts",
      "Receipt,Hosting",
      "Annual website hosting\nTotal paid $84\nBusiness account",
      "",
      8000,
    ],
  ];
  return {
    ...empty(),
    accounts: ["Studio", "Personal"],
    items: list.map(([title, kind, folder, tags, text, art, mins], i) => ({
      id: "ex" + i,
      title,
      kind,
      folder,
      tags: tagsOf(tags),
      text,
      art,
      time: Date.now() - mins * 60000,
      account: [1, 3, 4, 6, 7, 8].includes(i) ? "Studio" : "Personal",
      review: i === 4,
    })),
    links: ["ex0:ex2", "ex1:ex4", "ex0:ex5", "ex3:ex7"],
  };
}
