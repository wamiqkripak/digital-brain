import { useEffect } from "react";
import {spaceId} from "./spaces"
import {scanFolder,watched} from './photoFolder'
import { Capacitor, registerPlugin } from "@capacitor/core";
import { webGoogle } from "./googleWeb";
import {collect} from "./collection";import {localGrants} from "./vault";
import { ingest } from "./files";
import { mailPage, syncDevices } from "./google";
export const gallery = registerPlugin("BrainGallery");
export function useSync(session, toast, connected, commit) {
  useEffect(() => {
    if (
      !session ||
      session.demo ||
      (Capacitor.getPlatform() !== "android" && !webGoogle) ||
      !connected
    )
      return;
    let live = true,
      busy = false;
    const s = session.state,
      c = s.preferences || {};
    async function tick() {
      if (!live || document.hidden || busy || syncing) return;
      busy = true;
      try {
        const photos = (webGoogle||spaceId)
          ? null
          : await gallery.status().catch(() => null);
        if (live && photos?.enabled && photos?.ids.length)
          toast("New photos available in Connections.");
        const active = () => live && !document.hidden;
        if(active()&&webGoogle&&!spaceId&&watched(session)){
          const more=await scanFolder(session,commit,active)
          if(!active())return
          if(more)backfill=setTimeout(tick,12000)
        }
        const grants=await localGrants(session)
 if(active()&&session.key2&&(grants.length||c.autoPhotos)){
 const more=await collect(session,commit,active,photos,gallery)
 if(more&&active()){clearTimeout(backfill);backfill=setTimeout(tick,12000)}
 }else if (!grants.length&&c.autoMail && active() && session.key2 && c.mailAccount) {
          const r = await mailPage({
            query: c.mailQuery,
            auto: true,
            checkOnly: !c.autoSaveMail,
            account: c.mailAccount,
            known: [...s.items.map((x) => x.origin), ...(c.skip || [])],
          });
          if (active() && r.files.length) {
            if (!c.autoSaveMail)
              toast("New mail available. Open Connections → Gmail to review.");
            else {
              const items = [];
              for (const file of r.files) {
                if (!active()) return;
                const row = await ingest(file, s, () => {});
                items.push({ ...row, secret: true });
              }
              if (active())
                await commit(
                  { ...s, items: [...items, ...s.items] },
                  "New mail saved privately",
                );
            }
          }
        }
      } catch {
        if (live) toast("Import paused. Check source access and vault storage in Connections.");
      } finally {
        busy = false;
      }
    }
    let backfill;const initial = setTimeout(tick, 3000),
      poll = setInterval(tick, 300000);
    let syncing = false;
    async function synchronize() {
      const active = () => live && !document.hidden && navigator.onLine;
      if (syncing || busy) return;
      if (c.cloud && live && !document.hidden && navigator.onLine) {
        try {
          syncing = true;
          const items = await syncDevices(session, active);
          if (active() && items.length)
            await commit(
              { ...s, items: [...items, ...s.items] },
              "New memories synced",
            );
        } catch {
          if (active())
            toast(
              "Drive sync paused. Keep a local copy and check Connections.",
            );
        } finally {
          syncing = false;
        }
      }
    }
    const cloud = setTimeout(synchronize, 20000),
      pair = setInterval(synchronize, 180000);
    window.addEventListener("online", synchronize);
    window.addEventListener("online", tick);
    document.addEventListener("visibilitychange",tick)
    return () => {
      live = false;
      clearTimeout(backfill);clearInterval(pair);
      window.removeEventListener("online", synchronize);
      window.removeEventListener("online", tick);
      document.removeEventListener("visibilitychange",tick)
      clearTimeout(initial);
      clearInterval(poll);
      clearTimeout(cloud);
    };
  }, [session, connected]);
}
