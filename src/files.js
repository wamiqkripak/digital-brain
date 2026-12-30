import { Capacitor, registerPlugin } from "@capacitor/core";
import { classify, risk, norm } from "./model";
const native = Capacitor.isNativePlatform();
export const Voice = registerPlugin("LocalVoice");
const readURL = (file) =>
  new Promise((resolve, reject) => {
    let r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
let worker;
async function ocr(file) {
  const { createWorker } = await import("tesseract.js");
  const path = new URL("/ocr/", location.href).href;
  worker ??= createWorker("eng", 1, {
    workerPath: path + "worker.min.js",
    corePath: path.slice(0, -1),
    langPath: path.slice(0, -1),
    workerBlobURL: false,
    gzip: false,
    cacheMethod: "none",
  });
  const w = await worker;
  return (await w.recognize(file)).data.text.trim();
}
export async function stopOCR() {
  if (worker) {
    const w = worker;
    worker = null;
    try {
      await (await w).terminate();
    } catch {}
  }
}
async function pdfText(data) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    "/pdf-worker.js",
    location.href,
  ).href;
  const task = pdf.getDocument({
    data,
    isEvalSupported: false,
    useSystemFonts: true,
    disableFontFace: true,
  });
  try {
    const doc = await task.promise;
    let result = "";
    if (doc.numPages > 100)
      throw Error("Choose a PDF with 100 pages or fewer.");
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const words=(await page.getTextContent()).items.map((s) => s.str).join(" ")
      if(!words.trim()&&i<=8){
        const base=page.getViewport({scale:1})
        const viewport=page.getViewport({scale:Math.min(2,1900/Math.max(base.width,base.height))})
        const canvas=document.createElement('canvas')
        canvas.width=viewport.width;canvas.height=viewport.height
        try{
          await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise
          result+=await ocr(canvas)+"\n"
        }catch{}finally{canvas.width=canvas.height=1;page.cleanup()}
      }else result+=words+"\n"
    }
    return result.trim();
  } finally {
    await task.destroy();
  }
}
export async function ingest(file, state, progress) {
  if (file.size > 10 * 1024 * 1024 || !file.size)
    throw Error("Choose a nonempty file up to 10 MB.");
  const name = file.name,
    buf = await file.arrayBuffer();
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", buf)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
  let title = name.replace(/\.[^.]+$/, ""),
    kind = "Document",
    text = "",
    warning = "",
    mime = "text/plain",
    source = "",scene=null;
  if (/\.(mp4|webm|mov)$/i.test(name)) {
    kind = "Video";
    mime = /\.mov$/i.test(name)
      ? "video/quicktime"
      : /\.webm$/i.test(name)
        ? "video/webm"
        : "video/mp4";
  } else if (/\.(png|webp|jpg|jpeg)$/i.test(name)) {
    kind = "Photo";
    mime = /\.png$/i.test(name)
      ? "image/png"
      : /\.webp$/i.test(name)
        ? "image/webp"
        : "image/jpeg";
    progress("Reading text on this device…");
    try {
      text = await ocr(file);
    } catch {
      warning = "Image saved without OCR. Add a description to help find it.";
      await stopOCR();
    }
    if (!text)
      warning = "No readable text detected. Add a description to help find it.";
    progress("Organizing photo on this device…")
    try{
      scene=await (await import("./intelligence")).describePhoto(file)
      if(scene.label&&!text)warning=""
    }catch{warning="Visual grouping unavailable. You can still choose a folder."}
  } else if (/\.pdf$/i.test(name)) {
    mime = "application/pdf";
    text = await pdfText(buf);
    if (!text)
      warning = "Scanned PDF saved. Add a description to make it searchable.";
  } else if (/\.eml$/i.test(name)) {
    kind = "Email";
    mime = "message/rfc822";
    const PostalMime = (await import("postal-mime")).default;
    const mail = await PostalMime.parse(buf);
    title = mail.subject || title;
    source = mail.to?.[0]?.address || "";
    text =
      "From: " +
      (mail.from?.address || "Unknown") +
      "\nTo: " +
      source +
      "\n\n" +
      (mail.text || mail.html?.replace(/<[^>]*>/g, " ") || "");
  } else if (/\.(md|txt|csv)$/i.test(name)) {
    text = await file.text();
  } else
    throw Error(
      "Choose JPG, PNG, WebP, MP4, MOV, WebM, TXT, MD, CSV, PDF or EML.",
    );
  text = text.slice(0, 250000);
  if (file.brainSource) {
    title = file.brainSource.title;
    kind = "Chat";
  }
  const combined = title + " " + text,
    info = classify(combined, state.rules);
  const candidate =
    state.accounts.find((a) => norm(combined).includes(norm(a))) || source;
  const hint=kind==='Photo'&&/(?:^|\W|_)(picnic|school)(?:\W|_|$)/i.exec(name)?.[1]?.toLowerCase()
  const album=file.screenCapture?'Screenshots':hint?hint[0].toUpperCase()+hint.slice(1):scene?.label
  if(album){
    info.tags=[...new Set([album,...info.tags])]
    if(!state.rules?.[info.sig]&&(info.folder==='Personal'||info.review||hint||file.screenCapture||(!scene?.review&&info.folder!=='Receipts'))){
      info.folder=album;info.review=!hint&&!file.screenCapture&&!!scene?.review
    }
  }
  return {
    id: crypto.randomUUID(),
    title,
    kind,
    text,
    warning,
    mime,
    name,
    hash,
    file,
    time: file.when || (kind==='Photo' && file.lastModified>0 ? file.lastModified : Date.now()),
    ...info,
    ...(scene?{ai:{picture:scene.picture}}:{}),
    ...(file.chatName?{chatName:file.chatName,tags:[...new Set([file.chatName,...info.tags])]}:{}),
    ...(file.brainSource
      ? {
          provider: file.brainSource.provider,
          sourceTime: file.brainSource.sourceTime,
          tags: [file.brainSource.provider, ...info.tags],
        }
      : {}),
    ...(file.ref ? { origin: file.ref } : {}),
    secret: !!file.forcePrivate||risk(combined),
    account:
      file.owner ||
      state.accounts.find(
        (a) => source && source.toLowerCase() === a.toLowerCase(),
      ) ||
      "",
    suggested: file.owner ? "" : candidate || state.accounts[0] || "",
  };
}
export async function offer(blob, name, share = false) {
  name = name.replace(/[^a-z0-9_\-. ]/gi, "_").slice(-110);
  if (native) {
    const { Filesystem, Directory } = await import("@capacitor/filesystem");
    const { Share } = await import("@capacitor/share");
    const path = "exports/" + crypto.randomUUID() + "/" + name;
    const step = 3 * 1024 * 1024,
      location = { directory: Directory.Cache, path };
    const { uri } = await Filesystem.writeFile({
      ...location,
      data: (await readURL(blob.slice(0, step))).split(",")[1],
      recursive: true,
    });
    for (let offset = step; offset < blob.size; offset += step) {
      await Filesystem.appendFile({
        ...location,
        data: (await readURL(blob.slice(offset, offset + step))).split(",")[1],
      });
    }
    try {
      await Share.share({
        files: [uri],
        title: name,
        dialogTitle: "Save or share a copy",
      });
    } finally {
      setTimeout(
        () =>
          Filesystem.deleteFile({ path, directory: Directory.Cache }).catch(
            () => {},
          ),
        60000,
      );
    }
  } else {
    const file = new File([blob], name, { type: blob.type });
    if (share && navigator.canShare?.({ files: [file] }))
      await navigator.share({ files: [file] });
    else {
      const a = document.createElement("a");
      a.download = name;
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
  }
}
export async function speak() {
  if (Capacitor.getPlatform() === "android") return (await Voice.listen()).text;
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const msg =
    "Private voice search needs an on-device English speech model. Type your search here instead.";
  if (
    !Rec?.available ||
    (await Rec.available({ langs: ["en-US"], processLocally: true })) !==
      "available"
  )
    throw Error(msg);
  return new Promise((resolve, reject) => {
    const rec = new Rec();
    rec.lang = "en-US";
    rec.processLocally = true;
    rec.onresult = (e) => resolve(e.results[0][0].transcript);
    rec.onerror = () => reject(Error(msg));
    rec.onend = () => reject(Error("Nothing heard. Try again."));
    rec.start();
  });
}

// Read the From_ separator lines as bytes, leaving MIME bodies and attachments intact.
export async function messages(file) {
  if (!/\.mbox$/i.test(file.name)) return [file];
  if (file.size > 64 * 1024 * 1024)
    throw Error("Choose an MBOX export of 64 MB or less.");
  const data = new Uint8Array(await file.arrayBuffer()),
    bounds = [];
  for (let n = 0; n + 5 < data.length; n++) {
    if (n && data[n - 1] !== 10) continue;
    if (
      data[n] !== 70 ||
      data[n + 1] !== 114 ||
      data[n + 2] !== 111 ||
      data[n + 3] !== 109 ||
      data[n + 4] !== 32
    )
      continue;
    const end = data.indexOf(10, n);
    if (end < 0) break;
    const header = new TextDecoder().decode(
      data.subarray(n, Math.min(end, n + 320)),
    );
    if (!/^From \S+ .*\d{1,2}:\d{2}/.test(header)) continue;
    bounds.push([n, end + 1]);
    n = end;
    if (bounds.length > 200)
      throw Error("Choose a smaller MBOX export with up to 200 messages.");
  }
  if (!bounds.length) throw Error("Choose a valid MBOX email export.");
  return bounds.map(
    ([, start], i) =>
      new File(
        [file.slice(start, bounds[i + 1]?.[0] ?? file.size)],
        "email-" + (i + 1) + ".eml",
        { type: "message/rfc822" },
      ),
  );
}
