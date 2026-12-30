import { original } from "./vault";
import { search } from "./model";
let runtime, embed, clip, caption, encoder;
const base = new URL("/models/", location.href).href;
const opts = { device: "wasm", dtype: "q8", local_files_only: true };
let whisper
export async function transcribe(pcm){
 const t=await load()
 whisper??=t.pipeline('automatic-speech-recognition','whisper-tiny',opts)
 try{
 const result=await (await whisper)(pcm,{task:"transcribe",return_timestamps:false})
 return (result.text||"").trim()
 }catch(e){whisper=null;throw e}
}
async function load() {
  if (!runtime)
    runtime = import("@huggingface/transformers").then((t) => {
      t.env.allowRemoteModels = false;
      t.env.allowLocalModels = true;
      t.env.localModelPath = "/models/";
      t.env.useBrowserCache = false;
      t.env.useWasmCache = false;
      const wasm = t.env.backends.onnx.wasm;
      wasm.numThreads = 1;
      wasm.proxy = false;
      wasm.wasmPaths = { mjs: base + "ort.js", wasm: base + "ort.wasm" };
      return t;
    });
  return runtime;
}
function unit(a) {
  const n = Math.sqrt(a.reduce((v, x) => v + x * x, 0)) || 1;
  return Array.from(a, (v) => Math.round((v * 120) / n));
}
const dot = (a, b) =>
  a && b ? a.reduce((total, x, i) => total + x * b[i], 0) / 14400 : 0;
async function language(text) {
  const t = await load();
  embed ??= t.pipeline("feature-extraction", "all-MiniLM-L6-v2", opts);
  const vector = await (
    await embed
  )(text, { pooling: "mean", normalize: true });
  return unit(vector.data);
}
async function visualize(input) {
  const t = await load();
  clip ??= Promise.all([
    t.AutoProcessor.from_pretrained("clip-vit-base-patch32", opts),
    t.CLIPVisionModelWithProjection.from_pretrained(
      "clip-vit-base-patch32",
      opts,
    ),
  ]);
  const [proc, model] = await clip;
  const image = await t.RawImage.fromBlob(input);
  const { image_embeds } = await model(await proc(image));
  return unit(image_embeds.data);
}
async function concept(text) {
  const t = await load();
  encoder ??= Promise.all([
    t.AutoTokenizer.from_pretrained("clip-vit-base-patch32", opts),
    t.CLIPTextModelWithProjection.from_pretrained(
      "clip-vit-base-patch32",
      opts,
    ),
  ]);
  const [tok, model] = await encoder;
  const { text_embeds } = await model(
    tok([text], { padding: true, truncation: true, max_length: 77 }),
  );
  return unit(text_embeds.data);
}
const source = (x) => [x.title, ...x.tags, x.text?.slice(0, 3500)].join(" ");
const scenes={
 Picnic:"friends eating a picnic on a blanket in a park",
 School:"a school classroom full of students, desks and a chalkboard",
 Documents:"a scan of a printed paper document with words",
 Receipts:"a receipt with printed prices and a total",
 Screenshots:"a screenshot of a mobile app, chat or website",
 Travel:"a travel photo of an airport or a tourist landmark",
 Nature:"a landscape with mountains, beach, trees or water",
 Food:"a close photo of a meal on a plate",
 Pets:"a pet dog or cat",
 People:"a portrait of people or a selfie",
 Events:"a birthday party or wedding celebration",
 Other:"a miscellaneous photograph of objects"
}
let sceneVectors
async function labels(){
 const t=await load()
 await concept("photo")
 const [tok,model]=await encoder
 const texts=Object.values(scenes)
 const {text_embeds:out}=await model(tok(texts,{padding:true,truncation:true,max_length:77}))
 const n=out.data.length/texts.length
 return Object.keys(scenes).map((label,i)=>({label,v:unit(out.data.subarray(i*n,(i+1)*n))}))
}
export async function describePhoto(file){
 const picture=await visualize(file)
 sceneVectors??=labels().catch(err=>{sceneVectors=null;throw err})
 const scores=(await sceneVectors).map(x=>({label:x.label,value:dot(x.v,picture)})).sort((a,b)=>b.value-a.value)
 const best=scores[0]
 return {picture,label:best.label==='Other'||best.value<.16?'':best.label,review:best.value-scores[1].value<.017}
}
export async function indexLocal(items, progress, signal) {
  const list = [];
  for (const [idx, x] of items.entries()) {
    if (signal.aborted) throw Error("Cancelled");
    progress("Understanding " + (idx + 1) + " of " + items.length);
    const str = source(x),
      marker = Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str)),
        ),
      )
        .slice(0, 12)
        .join("-");
    if (x.ai?.marker === marker && !x.ai.unavailable) {
      list.push(x);
      continue;
    }
    const ai = { marker, words: await language(str) };
    if (x.kind === "Photo" && x.asset)
      ai.picture = x.ai?.picture||await visualize(await original(x));
    if (x.kind === "Video" && x.asset) {
      try {
        ai.frames = await sampleFrames(await original(x), signal);
      } catch (e) {
        if (signal.aborted) throw e;
        ai.unavailable = true;
      }
    }
    list.push({ ...x, ai });
  }
  return list;
}
export async function describeMatches(text,items,signal){
 const photos=items.filter(x=>x.kind==='Photo'||x.kind==='Video')
 const direct=search(photos,text)
 const ranked=direct.map(x=>({x,why:'Saved text, filename or tags'}))
 const ids=new Set(direct.map(x=>x.id))
 const indexed=photos.filter(x=>x.ai?.picture||x.ai?.frames?.length)
 if(!indexed.length)return {ranked,indexed:0}
 try{
  const v=await concept(text)
  if(signal.aborted)return
  const extra=indexed.filter(x=>!ids.has(x.id)).map(x=>({x,why:'Possible visual match',
    score:Math.max(dot(v,x.ai?.picture),...(x.ai?.frames||[]).map(f=>dot(v,f.vector)))
  })).filter(r=>r.score>=0.19).sort((a,b)=>b.score-a.score).slice(0,20)
  return {ranked:[...ranked,...extra],indexed:indexed.length}
 }catch{return {ranked,indexed:0,failed:true}}
}
export async function visuallyRelated(file,items,signal,report){
 const query=await visualize(file)
 const ranked=[]
 for(const [i,x] of items.entries()){
   if(signal.aborted)throw Error('Cancelled')
   if(x.kind!=='Photo'&&x.kind!=='Video')continue
   report('Comparing '+(i+1)+' of '+items.length)
   try{
    const pic=x.ai?.picture||(x.kind==='Photo'&&(x.asset||x.url)?await visualize(await original(x)):null)
    const score=Math.max(dot(query,pic),...(x.ai?.frames||[]).map(f=>dot(query,f.vector)))
    if(score>0)ranked.push({x,score})
   }catch{if(signal.aborted)throw Error('Cancelled')}
 }
 return ranked.sort((a,b)=>b.score-a.score).slice(0,12)
}
export async function semantic(items, query) {
  if (!query.trim()) return items;
  const literal = search(items, query);
  const words = await language(query);
  const visual = items.some((x) => x.ai?.picture || x.ai?.frames)
    ? await concept(query)
    : null;
  const matches = items
    .filter((x) => x.ai)
    .map((x) => {
      const verbal = dot(x.ai.words, words);
      const pict = dot(x.ai.picture, visual);
      const frames = (x.ai.frames || [])
        .map((f) => ({ at: f.at, score: dot(f.vector, visual) }))
        .sort((a, b) => b.score - a.score);
      const score = Math.max(
        verbal,
        (Math.max(pict, frames[0]?.score || 0) - 0.16) * 4,
      );
      return { x, score, at: frames[0]?.at };
    })
    .filter((i) => i.score > 0.25)
    .sort((a, b) => b.score - a.score);
  const seen = new Set();
  return [...matches.map((r) => r.x), ...literal].filter(
    (i) => !seen.has(i.id) && seen.add(i.id),
  );
}
async function sampleFrames(blob, signal) {
  const v = document.createElement("video"),
    url = URL.createObjectURL(blob);
  const ready = (name) =>
    new Promise((resolve, reject) => {
      const stop = () => {
        clearTimeout(timer);
        v.removeEventListener(name, yes);
        v.removeEventListener("error", no);
      };
      const yes = () => {
          stop();
          resolve();
        },
        no = () => {
          stop();
          reject(Error("Video format unsupported on this device."));
        };
      const timer = setTimeout(no, 12000);
      v.addEventListener(name, yes);
      v.addEventListener("error", no);
    });
  try {
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    const metadata = ready("loadeddata");
    v.src = url;
    await metadata;
    if (!Number.isFinite(v.duration) || !v.duration)
      throw Error("Video has no duration");
    const c = document.createElement("canvas");
    c.width = 384;
    c.height = Math.min(
      768,
      Math.round((c.width * v.videoHeight) / v.videoWidth),
    );
    const frames = [],
      count = Math.max(5, Math.min(12, Math.ceil(v.duration / 4)));
    for (let t = 0; t < count; t++) {
      if (signal.aborted) throw Error("Cancelled");
      const wait = ready("seeked");
      v.currentTime = (v.duration * (t + 0.5)) / count;
      await wait;
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      const frame = await new Promise((r) => c.toBlob(r, "image/jpeg"));
      const thumb = document.createElement("canvas");
      thumb.width = 112;
      thumb.height = Math.max(1, Math.floor((c.height * 112) / c.width));
      thumb.getContext("2d").drawImage(c, 0, 0, thumb.width, thumb.height);
      frames.push({
        at: v.currentTime,
        vector: await visualize(frame),
        thumb: thumb.toDataURL("image/jpeg", 0.58),
      });
    }
    return frames;
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  }
}
export async function bestFrame(item, q) {
  const vec = await concept(q);
  return item.ai.frames
    .map((f) => ({ at: f.at, score: dot(f.vector, vec) }))
    .sort((a, b) => b.score - a.score)[0].at;
}
