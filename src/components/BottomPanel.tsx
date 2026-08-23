import { useEffect, useRef, useState } from "react";
import type { Population, HistEntry } from "../sim/engine";
import { T } from "../sim/traits";
import { Icon } from "./ui";

interface GraphSpec { label: string; series: { name: string; color: string; get: (h: HistEntry) => number; unit?: string }[]; }

const GRAPHS: GraphSpec[] = [
  {
    label: "Population",
    series: [
      { name: "Population", color: "#53d8e8", get: (h) => h.n },
      { name: "Births", color: "#9bd356", get: (h) => h.births },
      { name: "Deaths", color: "#ff6b57", get: (h) => h.deaths },
    ],
  },
  {
    label: "Morphology",
    series: [
      { name: "Height (m)", color: "#ffb454", get: (h) => h.heightM },
      { name: "Mass (kg)", color: "#53d8e8", get: (h) => h.massKg },
      { name: "Bone density idx", color: "#e8d06b", get: (h) => h.genes[T.boneDens] },
      { name: "Muscle mass idx", color: "#ff8a7a", get: (h) => h.genes[T.muscleMass] },
    ],
  },
  {
    label: "Physiology",
    series: [
      { name: "Survival", color: "#9bd356", get: (h) => h.surv },
      { name: "Mean fitness", color: "#ffb454", get: (h) => h.meanFit },
      { name: "Energy balance", color: "#53d8e8", get: (h) => h.energyBal },
      { name: "Cost of transport", color: "#e8d06b", get: (h) => h.cot },
    ],
  },
  {
    label: "Genetics",
    series: [
      { name: "Diversity", color: "#9bd356", get: (h) => h.diversity },
      { name: "Selection diff.", color: "#ffb454", get: (h) => h.selDiff * 100 },
      { name: "Leg:torso idx", color: "#53d8e8", get: (h) => h.genes[T.legRatio] },
      { name: "Lung cap. idx", color: "#ff8a7a", get: (h) => h.genes[T.lungCap] },
    ],
  },
];

interface Props {
  pop: Population;
  running: boolean;
  speed: number;
  museum: boolean;
  scrubIdx: number | null;
  onPlayPause: () => void;
  onStep: (n: number) => void;
  onSpeed: (n: number) => void;
  onRunTo: () => void;
  onScrub: (idx: number | null) => void;
  onMuseum: (v: boolean) => void;
}

export default function BottomPanel(p: Props) {
  const [gIdx, setGIdx] = useState(0);
  const cur = p.scrubIdx;
  const lastIdx = Math.max(0, p.pop.history.length - 1);
  const gen = cur !== null ? p.pop.history[Math.min(cur, lastIdx)]?.gen ?? 0 : p.pop.generation;

  return (
    <div className="h-full flex gap-2 min-h-0">
      {/* timeline + controls */}
      <div className="w-[300px] shrink-0 panel p-2.5 flex flex-col">
        <div className="flex items-baseline justify-between">
          <span className="label-tag">Generation</span>
          {cur !== null && <button onClick={() => p.onScrub(null)} className="chip chip-on !text-[9px]">◉ scrubbing — return to live</button>}
        </div>
        <div className="font-display font-bold text-[26px] leading-tight text-amber-glow tick-num">
          {gen.toLocaleString()}
        </div>
        <div className="text-[10px] text-ink-300 tick-num -mt-0.5">
          {p.pop.name} · N {p.pop.N.toLocaleString()}{p.pop.extinct && <span className="text-coral-warn font-semibold"> · EXTINCT</span>}
        </div>

        <div className="mt-1.5">
          <input type="range" min={0} max={lastIdx} step={1} value={cur ?? lastIdx}
            onChange={(e) => p.onScrub(parseInt(e.target.value))} />
        </div>

        <div className="flex gap-1 mt-1.5 flex-wrap">
          <button className={`btn ${p.running ? "btn-on" : "btn-amber"} flex-1`} onClick={p.onPlayPause}>
            <span className="inline-flex items-center gap-1"><Icon name={p.running ? "pause" : "play"} size={11} />{p.running ? "Pause" : "Run"}</span>
          </button>
          <button className={`btn ${p.museum ? "btn-on" : "btn-cyan"}`} onClick={() => p.onMuseum(!p.museum)} title="Museum mode — replay evolution cinematically">
            <span className="inline-flex items-center gap-1"><Icon name="film" size={11} />Museum</span>
          </button>
        </div>
        <div className="flex gap-1 mt-1">
          {[1, 10, 100, 1000].map((n) => (
            <button key={n} className="btn flex-1 !px-1" onClick={() => p.onStep(n)}>+{n >= 1000 ? "1k" : n}</button>
          ))}
        </div>
        <div className="flex items-center gap-1 mt-1">
          <span className="label-tag shrink-0">Speed</span>
          {[1, 10, 50, 150].map((s) => (
            <button key={s} className={`chip flex-1 text-center ${p.speed === s ? "chip-on" : ""}`} onClick={() => p.onSpeed(s)}>{s}/f</button>
          ))}
        </div>
        <button className="btn btn-amber w-full mt-1.5" onClick={p.onRunTo}>
          ⏩ Run to target ({p.pop.params.targetGen.toLocaleString()})
        </button>
      </div>

      {/* graphs */}
      <div className="flex-1 panel p-2 flex flex-col min-w-0">
        <div className="flex items-center gap-1 mb-1.5 shrink-0">
          <span className="text-ink-400 mr-1"><Icon name="chart" size={13} /></span>
          {GRAPHS.map((g, i) => (
            <button key={g.label} className={`chip ${gIdx === i ? "chip-on" : ""}`} onClick={() => setGIdx(i)}>{g.label}</button>
          ))}
          <span className="flex-1" />
          <span className="tick-num text-[9px] text-ink-400">hover to inspect · {p.pop.history.length.toLocaleString()} samples</span>
        </div>
        <Graph key={gIdx} spec={GRAPHS[gIdx]} history={p.pop.history} scrubIdx={cur} pop={p.pop} />
      </div>
    </div>
  );
}

function Graph({ spec, history, scrubIdx, pop }: { spec: GraphSpec; history: HistEntry[]; scrubIdx: number | null; pop: Population }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<{ x: number; idx: number } | null>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const W = cv.clientWidth, H = cv.clientHeight;
    const dpr = Math.min(window.devicePixelRatio, 2);
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const n = history.length;
    if (n < 2) {
      ctx.fillStyle = "#5e8b94";
      ctx.font = "11px 'IBM Plex Mono', monospace";
      ctx.fillText("Run the simulation to accumulate data…", 14, H / 2);
      return;
    }
    const padL = 40, padR = 10, padT = 8, padB = 18;
    const gw = W - padL - padR, gh = H - padT - padB;
    // per-series y ranges share a normalized scale per series (own min/max)
    const ranges = spec.series.map((s) => {
      let mn = Infinity, mx = -Infinity;
      for (const h of history) { const v = s.get(h); if (v < mn) mn = v; if (v > mx) mx = v; }
      if (mx - mn < 1e-6) { mx = mn + 1; }
      return { mn, mx };
    });
    // grid
    ctx.strokeStyle = "#163036"; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padT + (gh * i) / 4;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    }
    const X = (i: number) => padL + (i / (n - 1)) * gw;
    // series
    spec.series.forEach((s, si) => {
      const { mn, mx } = ranges[si];
      const Y = (v: number) => padT + gh - ((v - mn) / (mx - mn)) * gh;
      ctx.strokeStyle = s.color; ctx.lineWidth = si === 0 ? 2 : 1.3;
      ctx.beginPath();
      const stride = Math.max(1, Math.floor(n / gw));
      for (let i = 0; i < n; i += stride) {
        const x = X(i), y = Y(s.get(history[i]));
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.lineTo(X(n - 1), Y(s.get(history[n - 1])));
      ctx.stroke();
      if (si === 0) {
        ctx.lineTo(X(n - 1), padT + gh); ctx.lineTo(padL, padT + gh); ctx.closePath();
        ctx.globalAlpha = 0.07; ctx.fillStyle = s.color; ctx.fill(); ctx.globalAlpha = 1;
      }
      // y label
      ctx.fillStyle = s.color; ctx.font = "9px 'IBM Plex Mono', monospace";
      const ly = padT + 10 + si * 11;
      ctx.fillText(`${s.name}`, padL + 6, ly);
      ctx.fillText(mx.toFixed(mx > 100 ? 0 : 2), W - padR - 34, ly);
    });
    // x labels
    ctx.fillStyle = "#5e8b94"; ctx.font = "9px 'IBM Plex Mono', monospace";
    ctx.fillText("g" + history[0].gen.toLocaleString(), padL, H - 5);
    ctx.fillText("g" + history[n - 1].gen.toLocaleString(), W - padR - 60, H - 5);
    // scrub line
    if (scrubIdx !== null) {
      const x = X(Math.min(scrubIdx, n - 1));
      ctx.strokeStyle = "#ffb454"; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + gh); ctx.stroke();
      ctx.setLineDash([]);
    }
    // hover
    if (hover) {
      const i = Math.round(((hover.x - padL) / gw) * (n - 1));
      if (i >= 0 && i < n) {
        const x = X(i);
        ctx.strokeStyle = "#93b6bc";
        ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + gh); ctx.stroke();
        spec.series.forEach((s, si) => {
          const { mn, mx } = ranges[si];
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(x, padT + gh - ((s.get(history[i]) - mn) / (mx - mn)) * gh, 2.6, 0, 7);
          ctx.fill();
        });
      }
    }
    void pop;
  });

  const onMove = (e: React.MouseEvent) => {
    const rect = ref.current!.getBoundingClientRect();
    setHover({ x: e.clientX - rect.left, idx: 0 });
  };
  const n = history.length;
  let tip: { gen: number; vals: { name: string; v: number; color: string }[] } | null = null;
  if (hover && n > 1 && ref.current) {
    const padL = 40, padR = 10;
    const gw = ref.current.clientWidth - padL - padR;
    const i = Math.max(0, Math.min(n - 1, Math.round(((hover.x - padL) / gw) * (n - 1))));
    tip = { gen: history[i].gen, vals: spec.series.map((s) => ({ name: s.name, v: s.get(history[i]), color: s.color })) };
  }

  return (
    <div className="relative flex-1 min-h-0">
      <canvas ref={ref} id="morpho-graph-canvas" className="w-full h-full block cursor-crosshair"
        onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
      {tip && (
        <div className="tooltip-pop absolute pointer-events-none panel p-2 text-[10px] z-10"
          style={{ left: Math.min(hover!.x + 12, (ref.current?.clientWidth ?? 300) - 150), top: 4 }}>
          <div className="tick-num text-amber-glow font-semibold mb-0.5">Gen {tip.gen.toLocaleString()}</div>
          {tip.vals.map((v) => (
            <div key={v.name} className="flex justify-between gap-3">
              <span style={{ color: v.color }}>{v.name}</span>
              <span className="tick-num text-ink-100">{v.v.toFixed(Math.abs(v.v) > 100 ? 0 : 2)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
