import React, { useState, useEffect, useRef } from "react";
import { Maximize2, Minimize2, Plus, Minus, RotateCcw } from "lucide-react";
import { related } from "./model";
import LivingBrain,{home} from "./LivingBrain"
const anchors = [
  [24, 33],
  [71, 23],
  [80, 56],
  [42, 63],
  [51, 25],
  [58, 46],
  [19, 54],
  [67, 69],
  [38, 42],
  [59, 15],
  [30, 66],
  [83, 40],
];
const colors = [
  "#61edff",
  "#ef93ff",
  "#ffaf92",
  "#958aff",
  "#83caff",
  "#b4adff",
  "#68dce0",
  "#ec90cc",
  "#90baff",
  "#dabbff",
  "#76deff",
  "#ffb5be",
];
function Sky() {
  const c = useRef();
  useEffect(() => {
    const el = c.current,
      ctx = el.getContext("2d");
    const stars = Array.from({ length: 210 }, (_, i) => [
      Math.random(),
      Math.random(),
      0.3 + Math.random() * 0.85,
      i % 4,
    ]);
    let frame,
      prev = 0;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = (t) => {
      if (t - prev > 65 || !prev) {
        prev = t;
        const w = el.width,
          h = el.height;
        ctx.clearRect(0, 0, w, h);
        for (const [x, y, size, j] of stars) {
          ctx.fillStyle = colors[j];
          ctx.globalAlpha = 0.36 + 0.25 * Math.sin(t / 1500 + 200 * x);
          ctx.beginPath();
          ctx.arc(w * x, h * y, size * 1.45, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
      if (!still) frame = requestAnimationFrame(draw);
    };
    draw(0);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas aria-hidden ref={c} width="1200" height="900" />;
}
import { tiers } from "./tiers";
export default function BrainMap({
  plan = "free",
  items,
  state,
  open,
  full,
  setFull,
  query,
  focus,
  setFocus,
}) {
  const [zoom, setZoom] = useState(1),
    [pos, setPos] = useState([0, 0]),
    drag = useRef();
  const [batch, setBatch] = useState(0)
 const view=useRef(home(plan))
 useEffect(()=>{view.current=home(plan)},[plan])
 function angle(pitch){view.current={pitch,yaw:0,manual:true}}
  const slice = 12;
  const activeBatch = batch * slice < items.length ? batch : 0;
  const points = items.slice(activeBatch * slice, (activeBatch + 1) * slice);
  useEffect(() => setBatch(0), [query]);
  useEffect(() => {
    setZoom(1);
    setPos([0, 0]);
  }, [full, query]);
  function start(e) {
    if(e.target.closest("button"))return
 drag.current={x:e.clientX,y:e.clientY,...view.current}
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (!drag.current) return;
    const d=drag.current
 view.current={manual:true,yaw:d.yaw+(e.clientX-d.x)*.012,pitch:Math.max(-1.57,Math.min(1.57,d.pitch+(e.clientY-d.y)*.012))}
  }
  function change(v) {
    setZoom(v);
    if (v <= 1) setPos([0, 0]);
  }
  return (
    <div
      className={"sky " + (full ? "immersive" : "")}
      aria-label="Interactive memory map"
    >
      <Sky />
      <div
        className="mapFrame"
        onPointerDown={start}
        onPointerMove={move}
        onPointerCancel={() => (drag.current = null)}
        onPointerUp={() => (drag.current = null)}
        style={{touchAction:"none",cursor:"grab"}}
        tabIndex={0} role="group" aria-label="Rotate brain with touch or arrow keys"
        onKeyDown={e=>{if(!e.key.startsWith("Arrow"))return;e.preventDefault();const v=view.current;v.manual=true;v.yaw+=e.key==="ArrowLeft"?-.2:e.key==="ArrowRight"?.2:0;v.pitch=Math.max(-1.57,Math.min(1.57,v.pitch+(e.key==="ArrowUp"?.2:e.key==="ArrowDown"?-.2:0)))}}
      >
        <div
          className={plan === "free" ? "field" : "field paidField " + plan}
          style={{
            transform:
              "translate(" +
              pos[0] +
              "px," +
              pos[1] +
              "px) scale(" +
              zoom +
              ")",
          }}
        >
          <LivingBrain plan={plan} view={view}/>
          <img hidden
            draggable="false"
            className="brain"
            src={tiers[plan].image}
            alt={tiers[plan].brain + " brain with linked memories"}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="joins"
          >
            {points.flatMap((a, i) =>
              points.map((b, j) =>
                i < j && related(a, b, state) ? (
                  <path
                    key={a.id + b.id}
                    d={
                      "M" +
                      anchors[i].join(",") +
                      " Q" +
                      (anchors[i][0] + anchors[j][0]) / 2 +
                      " " +
                      (Math.min(anchors[i][1], anchors[j][1]) - 14) +
                      " " +
                      anchors[j].join(",")
                    }
                  />
                ) : null,
              ),
            )}
          </svg>
          {points.map((x, i) => (
            <button
              type="button"
              className={"pin " + (focus === x.id ? "focused" : "")}
              key={x.id}
              style={{
                left: anchors[i][0] + "%",
                top: anchors[i][1] + "%",
                "--tint": colors[i],
                "--lag": -i * 0.41 + "s",
                "--inverse": 1 / zoom,
              }}
              onFocus={() => setFocus(x.id)}
              onMouseEnter={() => setFocus(x.id)}
              onMouseLeave={() => setFocus("")}
              onBlur={() => setFocus("")}
              onClick={() => open(x)}
              aria-label={"Preview " + x.title}
            >
              <i />
              {focus === x.id && (
                <span
                  className={
                    "tooltip " +
                    (anchors[i][0] > 65
                      ? "west"
                      : anchors[i][0] < 30
                        ? "east"
                        : "")
                  }
                >
                  {x.title}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="mapTools">
        <button aria-label="Front view" onClick={()=>angle(0)}>Front</button>
        <button aria-label="Top view" onClick={()=>angle(Math.PI/2)}>Top</button>
        {full && (
          <>
            <button
              aria-label="Zoom in"
              disabled={zoom >= 2.5}
              onClick={() => change(zoom + 0.5)}
            >
              <Plus />
            </button>
            <button
              aria-label="Zoom out"
              disabled={zoom <= 1}
              onClick={() => change(zoom - 0.5)}
            >
              <Minus />
            </button>
            <button aria-label="Reset map" onClick={() => {view.current=home(plan);change(1)}}>
              <RotateCcw />
            </button>
          </>
        )}
        <button
          aria-label={full ? "Close full map" : "Expand map"}
          onClick={() => setFull(!full)}
        >
          {full ? <Minimize2 /> : <Maximize2 />}
        </button>
      </div>
      {items.length > slice && (
        <button
          className="mapNext"
          onClick={() =>
            setBatch((activeBatch + 1) % Math.ceil(items.length / slice))
          }
        >
          {activeBatch * slice + 1}–{activeBatch * slice + points.length} of{" "}
          {items.length} · Next
        </button>
      )}
      {full && (
        <div className="fullLabel">
          {points.length} visible memories · Drag to rotate
        </div>
      )}
    </div>
  );
}
