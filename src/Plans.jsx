import React, { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Purchases } from "@revenuecat/purchases-capacitor";
import { Check, Crown, Layers, Feather, RefreshCw } from "lucide-react";
import { currentTier, tiers, limitBytes, readableSize } from "./tiers";
import { storageBytes } from "./vault";
import LivingBrain,{home} from "./LivingBrain"
function Preview({plan}){
 const view=React.useRef(home(plan)),drag=React.useRef()
 return <div className="spinPreview" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,...view.current}}} onPointerMove={e=>{const d=drag.current;if(!d)return;view.current={manual:true,yaw:d.yaw+(e.clientX-d.x)*.016,pitch:d.pitch+(e.clientY-d.y)*.016}}} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}><LivingBrain view={view} plan={plan} small/></div>
}
const platform = Capacitor.getPlatform();
const apiKey =
  platform === "android"
    ? import.meta.env.VITE_RC_ANDROID_KEY
    : platform === "ios"
      ? import.meta.env.VITE_RC_IOS_KEY
      : "";
const canUse =
  apiKey &&
  (apiKey.startsWith(platform === "android" ? "goog_" : "appl_") ||
    apiKey.startsWith("test_"));
const options = [
  [
    "basic",
    Feather,
    "Store, view and search",
    "Folders, private search and the Ember brain",
  ],
  [
    "standard",
    Layers,
    "Connected workspace",
    "Google imports, gallery and encrypted sync",
  ],
  [
    "premium",
    Crown,
    "Intelligent library",
    "Meaning-based search and video scene matching",
  ],
];
let configured;
async function initialize() {
  if (!canUse) throw Error("Store configuration required");
  configured ??= Purchases.configure({ apiKey });
  return configured;
}
export function usePlan() {
  const [plan, choose] = useState("free");
  useEffect(() => {
    if (!canUse) return;
    let live = true,
      listener;
    function update(info) {
      if (live) choose(currentTier(info));
    }
    const refresh = () =>
      initialize()
        .then(() => Purchases.getCustomerInfo())
        .then((r) => update(r.customerInfo))
        .catch(() => {});
    const visible = () => {
      if (!document.hidden) refresh();
    };
    initialize()
      .then(async () => {
        if (!live) return;
        listener = await Purchases.addCustomerInfoUpdateListener(update);
        if (!live)
          await Purchases.removeCustomerInfoUpdateListener({
            listenerToRemove: listener,
          });
      })
      .catch(() => {});
    refresh();
    document.addEventListener("visibilitychange", visible);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", visible);
      if (listener)
        Purchases.removeCustomerInfoUpdateListener({
          listenerToRemove: listener,
        }).catch(() => {});
    };
  }, []);
  return plan;
}
export default function Plans({ session, plan = "free" } = {}) {
  const [preview, show] = useState(null),
    [used, size] = useState(null);
  useEffect(() => {
    let live = true;
    if (session?.key2)
      storageBytes(session.v)
        .then((n) => {
          if (live) size(n);
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [session]);
  const [period, choose] = useState("monthly"),
    [info, setInfo] = useState(null),
    [packages, setPackages] = useState([]),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [pending, pick] = useState(null);
  const active = info?.entitlements?.active || {};
  async function update(action) {
    if (!canUse || busy) return;
    setBusy(true);
    setNotice("");
    try {
      await initialize();
      if (action === "restore") {
        setInfo((await Purchases.restorePurchases()).customerInfo);
        setNotice("Store access refreshed.");
      } else if (action === "purchase" && pending) {
        const res = await Purchases.purchasePackage({ aPackage: pending });
        setInfo(res.customerInfo);
        pick(null);
        setNotice("Store status updated.");
      } else {
        const res = await Purchases.getCustomerInfo();
        setInfo(res.customerInfo);
        const catalog = await Purchases.getOfferings();
        setPackages(catalog.current?.availablePackages || []);
      }
    } catch (e) {
      setNotice(
        e.userCancelled
          ? "Purchase cancelled."
          : "Store unavailable. Check the store account and product configuration.",
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!canUse) return;
    let alive = true,
      listener;
    update("load");
    initialize()
      .then(async () => {
        if (!alive) return;
        listener = await Purchases.addCustomerInfoUpdateListener((value) => {
          if (alive) setInfo(value);
        });
      })
      .catch(() => {});
    const refresh = () => {
      if (document.visibilityState === "visible") update("load");
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", refresh);
      if (listener)
        Purchases.removeCustomerInfoUpdateListener({
          listenerToRemove: listener,
        }).catch(() => {});
    };
  }, []);
  return (
    <div className="plans">
      <div className="storageHead">
        <img src={tiers[plan].image} alt="" />
        <div>
          <small>Your plan</small>
          <h2>
            {tiers[plan].name} · {tiers[plan].gb} GB
          </h2>
          {used !== null ? (
            <>
              <progress value={Math.min(1, used / limitBytes(plan))} max="1" />
              <small>{readableSize(used)} used on this device</small>
            </>
          ) : (
            <small>
              {session?.demo
                ? "Sample workspace"
                : "Unlock private search to view usage"}
            </small>
          )}
        </div>
      </div>
      <small>
        Free includes 5 GB to store, view and search. Device capacity and
        available Drive storage also apply.
      </small>
      {preview && (
        <div className="brainPeek"><Preview key={preview} plan={preview}/>
          <button className="link" onClick={() => show(null)}>
            Close preview
          </button>
          <img
            src={tiers[preview].image}
            alt={tiers[preview].brain + " brain preview"}
          />
          <h3>
            {tiers[preview].brain} · {tiers[preview].name}
          </h3>
          <small>Drag to rotate · {tiers[preview].gb} GB plan limit</small>
        </div>
      )}
      <p>
        {!canUse
          ? "Plan preview. No store is connected and no payments are enabled. Tap a brain to preview. These limits do not provision cloud space."
          : "Prices and renewal status come from your app store. The plan benefits below are proposed."}
      </p>
      <div className="toggle">
        {["monthly", "annual"].map((p) => (
          <button
            key={p}
            className={p === period ? "selected" : ""}
            onClick={() => {
              pick(null);
              choose(p);
            }}
          >
            {p}
          </button>
        ))}
      </div>
      {options.map(([key, Icon, title, desc]) => {
        const item = packages.find((p) => p.identifier === key + "_" + period);
        const entitlement = active[key],
          date = entitlement?.expirationDate;
        return (
          <section className={"tier " + key} key={key}>
            <div className="row">
              <button
                className="tierThumb"
                aria-label={"Preview " + tiers[key].brain}
                onClick={(e) => {
                  show(key);
                  e.currentTarget
                    .closest("dialog")
                    ?.scrollTo({ top: 0, behavior: "smooth" });
                  e.currentTarget
                    .closest(".dialogbody")
                    ?.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <img src={tiers[key].image} alt="" />
              </button>
              <div>
                <h2>{key}</h2>
                <small>
                  {tiers[key].brain} · {tiers[key].gb} GB
                </small>
              </div>
              <b>{item?.product.priceString || "—"}</b>
            </div>
            <strong>{title}</strong>
            <small>{desc}</small>
            {entitlement ? (
              <p>
                <Check size={14} /> Active ·{" "}
                {date
                  ? (entitlement.willRenew ? "Renews " : "Expires ") +
                    new Date(date).toLocaleDateString()
                  : "No expiry"}
              </p>
            ) : item && !Object.keys(active).length ? (
              <button className="sub" onClick={() => pick(item)}>
                Review subscription
              </button>
            ) : null}
          </section>
        );
      })}
      {pending && (
        <div className="warning">
          <p>
            {pending.product.title} · {pending.product.priceString} {period}.
            Renews automatically until cancelled through your store. You will
            confirm in the store.
          </p>
          <button
            disabled={busy}
            className="primary"
            onClick={() => update("purchase")}
          >
            Continue to store
          </button>
          <button className="link" onClick={() => pick(null)}>
            Cancel
          </button>
        </div>
      )}
      {canUse && (
        <>
          <button
            className="link"
            disabled={busy}
            onClick={() => update("restore")}
          >
            <RefreshCw />
            Restore purchases
          </button>
          {info?.managementURL &&
            /^https:\/\/(play\.google\.com|apps\.apple\.com)\//.test(
              info.managementURL,
            ) && (
              <a
                className="link"
                href={info.managementURL}
                target="_blank"
                rel="noreferrer"
              >
                Manage renewal in store
              </a>
            )}
        </>
      )}
      {notice && <p>{notice}</p>}
    </div>
  );
}
