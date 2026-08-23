import { useEffect, useMemo, useRef, useState } from "react";
import { AnatomyScene } from "../three/scene";
import type { Population, Derived } from "../sim/engine";
import { derive, exportCSV, exportJSON, experimentSummary, interpret, baselineDerived } from "../sim/engine";
import { BASELINE_GENES, TRAITS, T, type Environment, type SimParams } from "../sim/traits";
import { Icon, download } from "./ui";

function Shell({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="modal-back" onClick={onClose}>
      <div className={`panel rise-in max-h-[92vh] overflow-y-auto ${wide ? "w-[1060px]" : "w-[680px]"} max-w-[95vw] p-4`}
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-bold text-[15px] tracking-widest uppercase text-amber-glow">{title}</h2>
          <button onClick={onClose} className="text-ink-300 hover:text-ink-50"><Icon name="close" size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ── Anatomy / Compare viewer ────────────────────────────────────────────────
export interface AnatomySource { label: string; genes: number[]; color: string; }

export function AnatomyModal({ sources, initial, onClose }: {
  sources: AnatomySource[]; initial: AnatomySource[]; onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<AnatomyScene | null>(null);
  const [slots, setSlots] = useState<AnatomySource[]>(initial.slice(0, 4));
  const [mode, setMode] = useState<"skin" | "muscle" | "skeleton">("skin");
  const [spin, setSpin] = useState(true);

  useEffect(() => {
    if (!canvasRef.current) return;
    const s = new AnatomyScene(canvasRef.current);
    sceneRef.current = s;
    return () => s.dispose();
  }, []);
  useEffect(() => { sceneRef.current?.setBodies(slots); }, [slots]);
  useEffect(() => { sceneRef.current?.setMode(mode); }, [mode]);
  useEffect(() => { if (sceneRef.current) sceneRef.current.turntable = spin; }, [spin]);

  const deriveds = useMemo(() => slots.map((s) => derive(s.genes, {
    gravity: 1, pressure: 1, oxygen: 21, temperature: 18, terrain: "plains",
    food: 70, water: 70, dayLength: 24, disasters: false, stability: "stable",
  }, 1)), [slots]);

  return (
    <Shell title="Evolutionary Anatomy Viewer" onClose={onClose} wide>
      <div className="flex gap-3">
        <div className="flex-1">
          <div className="panel-inset relative overflow-hidden" style={{ height: 430 }}>
            <canvas ref={canvasRef} className="w-full h-full block" />
            <div className="absolute top-2 left-2 flex gap-1">
              {(["skin", "muscle", "skeleton"] as const).map((m) => (
                <button key={m} className={`chip ${mode === m ? "chip-on" : ""}`} onClick={() => setMode(m)}>{m}</button>
              ))}
              <button className={`chip ${spin ? "chip-on" : ""}`} onClick={() => setSpin(!spin)}>turntable</button>
            </div>
            <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-6 pointer-events-none">
              {slots.map((s, i) => (
                <div key={i} className="text-center">
                  <div className="text-[10px] font-semibold" style={{ color: s.color }}>{s.label}</div>
                  <div className="tick-num text-[10px] text-ink-200">
                    {deriveds[i]?.height.toFixed(2)}m · {deriveds[i]?.mass.toFixed(0)}kg
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2 mt-2">
            {deriveds[0] && slots.map((_, i) => i > 0 && (
              <div key={i} className="panel-inset p-1.5 text-[9px] tick-num">
                <div className="text-ink-300 mb-0.5">Δ vs slot 1</div>
                <div>height {fmtPct(deriveds[i].height, deriveds[0].height)}</div>
                <div>mass {fmtPct(deriveds[i].mass, deriveds[0].mass)}</div>
                <div>jump {fmtPct(deriveds[i].jumpH, deriveds[0].jumpH)}</div>
                <div>COT {fmtPct(deriveds[0].cot, deriveds[i].cot)}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="w-[250px] shrink-0">
          <div className="label-tag mb-1">Compare slots ({slots.length}/4)</div>
          {slots.map((s, i) => (
            <div key={i} className="panel-inset p-2 mb-1.5">
              <div className="flex items-center gap-1.5 mb-1">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} />
                <span className="text-[10px] font-semibold text-ink-100 flex-1 truncate">{s.label}</span>
                <button className="text-ink-400 hover:text-coral-warn" onClick={() => setSlots(slots.filter((_, j) => j !== i))}>
                  <Icon name="close" size={10} />
                </button>
              </div>
              <select className="w-full !text-[10px]" value={s.label}
                onChange={(e) => {
                  const src = sources.find((x) => x.label === e.target.value);
                  if (src) setSlots(slots.map((x, j) => (j === i ? { ...src } : x)));
                }}>
                {sources.map((src) => <option key={src.label} value={src.label}>{src.label}</option>)}
              </select>
              {deriveds[i] && (
                <div className="grid grid-cols-2 gap-x-2 mt-1 text-[9px] tick-num text-ink-300">
                  <span>bone {s.genes[T.boneDens].toFixed(0)}</span>
                  <span>muscle {s.genes[T.muscleMass].toFixed(0)}</span>
                  <span>leg {s.genes[T.legRatio].toFixed(0)}</span>
                  <span>lung {s.genes[T.lungCap].toFixed(0)}</span>
                </div>
              )}
            </div>
          ))}
          {slots.length < 4 && (
            <button className="btn w-full !text-[9px]"
              onClick={() => setSlots([...slots, sources[Math.min(slots.length, sources.length - 1)]])}>
              + add body
            </button>
          )}
          <p className="text-[9px] text-ink-400 mt-2 leading-snug">
            Bodies are generated procedurally from continuous gene values — no predefined models. Muscle view shows contractile tissue distribution; skeleton view shows the load-bearing frame.
          </p>
        </div>
      </div>
    </Shell>
  );
}
function fmtPct(v: number, base: number): string {
  const p = (v / Math.max(0.001, base) - 1) * 100;
  return `${p >= 0 ? "+" : ""}${p.toFixed(0)}%`;
}

// ── Evolution Lab (split populations) ──────────────────────────────────────
export function LabModal({ onClose, onLaunch }: {
  onClose: () => void;
  onLaunch: (gravs: number[]) => void;
}) {
  const [gravs, setGravs] = useState<number[]>([0.2, 0.5, 1.0, 1.5, 2.0, 3.0]);
  const [n, setN] = useState(6);
  return (
    <Shell title="Evolution Lab — Split Population Experiment" onClose={onClose}>
      <p className="text-[11px] text-ink-200 leading-snug mb-3">
        One identical founder population is forked into parallel planets at different gravities. All other environmental parameters are shared, so morphological divergence is attributable to gravity-driven selection. This builds the experimental evolutionary tree.
      </p>
      <div className="label-tag mb-1">Number of branches</div>
      <div className="flex gap-1 mb-3">
        {[2, 3, 4, 5, 6].map((k) => (
          <button key={k} className={`chip ${n === k ? "chip-on" : ""}`} onClick={() => {
            setN(k);
            setGravs((g) => {
              const base = [0.2, 0.5, 1.0, 1.5, 2.0, 3.0];
              return base.slice(0, k).map((v, i) => g[i] ?? v);
            });
          }}>{k}</button>
        ))}
      </div>
      <div className="panel-inset p-2.5 mb-3 tick-num text-[10px] text-ink-300 leading-[1.7]">
        <div><span className="text-cyan-data">◉</span> Founder population <span className="text-ink-400">(identical genomes · shared seed)</span></div>
        {gravs.slice(0, n).map((g, i) => (
          <div key={i} className="pl-3">
            <span className="text-ink-400">{i === n - 1 ? "└──" : "├──"}</span>{" "}
            <span style={{ color: ["#ffb454", "#53d8e8", "#ff6b57", "#9bd356", "#e8d06b", "#f2a0c0"][i] }}>Population {"ABCDEF"[i]}</span>
            <span className="text-ink-400"> → </span>
            <span className="text-amber-glow">{g.toFixed(2)} g</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2 mb-3">
        {gravs.slice(0, n).map((g, i) => (
          <div key={i} className="panel-inset p-2">
            <div className="label-tag mb-1" style={{ color: ["#ffb454", "#53d8e8", "#ff6b57", "#9bd356", "#e8d06b", "#f2a0c0"][i] }}>
              Population {"ABCDEF"[i]}
            </div>
            <input type="range" min={0.1} max={3} step={0.01} value={g} className="cyan"
              onChange={(e) => setGravs(gravs.map((x, j) => (j === i ? parseFloat(e.target.value) : x)))} />
            <div className="tick-num text-[11px] text-ink-100 mt-0.5">{g.toFixed(2)} g</div>
          </div>
        ))}
      </div>
      <button className="btn btn-amber w-full" onClick={() => { onLaunch(gravs.slice(0, n)); onClose(); }}>
        ⚡ Fork founder population & run experiment
      </button>
    </Shell>
  );
}

// ── Experiment manager ─────────────────────────────────────────────────────
export interface SavedExp {
  id: string; name: string; date: string; env: Environment; params: SimParams;
  generation: number; popSize: number; finalGenes: number[];
  stats: { height: number; mass: number; boneDens: number; muscleMass: number; survival: number; diversity: number; cot: number };
}

export function ExperimentsModal({ pops, saved, onSave, onLoad, onDelete, onDuplicate, onClose }: {
  pops: Population[]; saved: SavedExp[];
  onSave: (name: string) => void; onLoad: (e: SavedExp) => void; onDelete: (id: string) => void;
  onDuplicate: (e: SavedExp) => void; onClose: () => void;
}) {
  const [name, setName] = useState("");
  return (
    <Shell title="Experiment Records" onClose={onClose} wide>
      <div className="flex gap-2 mb-3">
        <input type="text" placeholder={`Experiment #${saved.length + 1} — e.g. 2g mountain run`}
          className="flex-1" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-amber" onClick={() => { onSave(name || `Experiment #${saved.length + 1}`); setName(""); }}>
          <span className="inline-flex items-center gap-1"><Icon name="save" size={12} />Save active</span>
        </button>
      </div>

      {saved.length === 0 ? (
        <p className="text-[11px] text-ink-300 py-4 text-center">No saved experiments yet. Configure an environment, run generations, then save the result here for later comparison.</p>
      ) : (
        <>
          <div className="overflow-x-auto mb-3">
            <table className="w-full text-[10px] tick-num">
              <thead>
                <tr className="label-tag !text-[8px] text-left">
                  <th className="pb-1 pr-2 font-medium">Experiment</th>
                  <th className="pb-1 pr-2 font-medium">Gravity</th>
                  <th className="pb-1 pr-2 font-medium">Terrain</th>
                  <th className="pb-1 pr-2 font-medium">Gens</th>
                  <th className="pb-1 pr-2 font-medium">Height</th>
                  <th className="pb-1 pr-2 font-medium">Mass</th>
                  <th className="pb-1 pr-2 font-medium">Bone</th>
                  <th className="pb-1 pr-2 font-medium">Muscle</th>
                  <th className="pb-1 pr-2 font-medium">Surv.</th>
                  <th className="pb-1 pr-2 font-medium">Divers.</th>
                  <th className="pb-1 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {saved.map((e) => (
                  <tr key={e.id} className="border-t border-ink-800 hover:bg-ink-800/50">
                    <td className="py-1 pr-2 text-ink-100 font-body">{e.name}<div className="text-[8px] text-ink-400">{e.date}</div></td>
                    <td className="py-1 pr-2 text-amber-glow">{e.env.gravity}g</td>
                    <td className="py-1 pr-2 text-ink-300">{e.env.terrain}</td>
                    <td className="py-1 pr-2">{e.generation.toLocaleString()}</td>
                    <td className="py-1 pr-2">{e.stats.height.toFixed(2)}m</td>
                    <td className="py-1 pr-2">{e.stats.mass.toFixed(0)}kg</td>
                    <td className="py-1 pr-2">{e.stats.boneDens.toFixed(0)}</td>
                    <td className="py-1 pr-2">{e.stats.muscleMass.toFixed(0)}</td>
                    <td className="py-1 pr-2">{(e.stats.survival * 100).toFixed(0)}%</td>
                    <td className="py-1 pr-2">{e.stats.diversity.toFixed(0)}</td>
                    <td className="py-1 whitespace-nowrap">
                      <button className="btn !text-[8px] !px-2 !py-0.5 mr-1" onClick={() => onLoad(e)}>Load</button>
                      <button className="btn !text-[8px] !px-2 !py-0.5 mr-1" onClick={() => onDuplicate(e)} title="Duplicate record">⧉</button>
                      <button className="btn btn-danger !text-[8px] !px-2 !py-0.5" onClick={() => onDelete(e.id)}>✕</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="label-tag mb-1">Export running populations</div>
          <div className="flex flex-wrap gap-1">
            {pops.map((p) => (
              <span key={p.id} className="inline-flex items-center gap-1 panel-inset px-2 py-1">
                <span className="text-[10px]" style={{ color: p.color }}>{p.name}</span>
                <button className="chip" onClick={() => download(`${p.name}-history.csv`, exportCSV(p), "text/csv")}>CSV</button>
                <button className="chip" onClick={() => download(`${p.name}-experiment.json`, exportJSON(p), "application/json")}>JSON</button>
                <button className="chip" onClick={() => download(`${p.name}-summary.txt`, experimentSummary(p), "text/plain")}>Summary</button>
                <button className="chip" onClick={() => {
                  const c = document.getElementById("morpho-graph-canvas") as HTMLCanvasElement | null;
                  if (c) download(`${p.name}-graph.png`, c.toDataURL("image/png"), "image/png");
                }}>Graph PNG</button>
              </span>
            ))}
          </div>
        </>
      )}
    </Shell>
  );
}

// ── Final report ───────────────────────────────────────────────────────────
export function ReportModal({ pop, derived, onClose, onShowcase }: {
  pop: Population; derived: Derived; onClose: () => void; onShowcase: () => void;
}) {
  const last = pop.history[pop.history.length - 1];
  const first = pop.history[0];
  const g = pop.env.gravity;
  return (
    <Shell title="What Did They Become?" onClose={onClose} wide>
      <div className="text-center mb-3">
        <div className="font-display font-bold text-[26px] tracking-[0.25em] text-amber-glow">EVOLUTION COMPLETE</div>
        <div className="text-[11px] text-ink-300 tick-num mt-1">
          {pop.name} · {g} g · {pop.env.terrain} · seed {pop.seed}
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2 mb-3 text-center">
        <ReportStat label="Starting pop" v={String(pop.params.popSize)} />
        <ReportStat label="Final pop" v={pop.N.toLocaleString()} />
        <ReportStat label="Generations" v={pop.generation.toLocaleString()} />
        <ReportStat label="Survival" v={(last.surv * 100).toFixed(1) + "%"} />
        <ReportStat label="Avg height" v={derived.height.toFixed(2) + " m"} sub={`${fmtPct(derived.height, first.heightM)} vs start`} />
        <ReportStat label="Avg mass" v={derived.mass.toFixed(1) + " kg"} sub={`${fmtPct(derived.mass, first.massKg)} vs start`} />
        <ReportStat label="Energy balance" v={last.energyBal.toFixed(0)} sub="eu/day" />
        <ReportStat label="Diversity" v={last.diversity.toFixed(1)} sub="/100" />
      </div>
      <div className="grid grid-cols-2 gap-3 mb-3">
        <div>
          <div className="label-tag mb-1">Major trait changes (start → now)</div>
          <div className="panel-inset p-2 max-h-52 overflow-y-auto">
            {TRAITS.map((t, i) => ({ t, d: last.genes[i] - first.genes[i], v: last.genes[i] }))
              .sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 10)
              .map(({ t, d, v }) => (
                <div key={t.key} className="flex justify-between text-[10px] tick-num py-[2px] border-b border-ink-800/50 last:border-0">
                  <span className="text-ink-200 font-body">{t.label}</span>
                  <span>
                    <span className="text-ink-400">{first.genes[TRAITS.indexOf(t)].toFixed(0)} → </span>
                    <span className="text-ink-100">{v.toFixed(0)}</span>
                    <span className={d > 0 ? "text-moss-ok" : d < 0 ? "text-coral-warn" : "text-ink-400"}> ({d > 0 ? "+" : ""}{d.toFixed(1)})</span>
                  </span>
                </div>
              ))}
          </div>
        </div>
        <div>
          <div className="label-tag mb-1">Simulation interpretation</div>
          <div className="panel-inset p-2 max-h-52 overflow-y-auto space-y-1.5">
            {interpret(pop).map((l, i) => (
              <p key={i} className="text-[10px] text-ink-200 leading-snug">{l}</p>
            ))}
          </div>
        </div>
      </div>
      <div className="flex items-start gap-2 p-2 rounded border border-cyan-data/30 bg-cyan-data/5 mb-3">
        <span className="text-cyan-data mt-0.5"><Icon name="alert" size={13} /></span>
        <p className="text-[10px] text-ink-200 leading-snug">
          Speculative computational model — not a prediction of actual human evolution. Outcomes are emergent properties of this model's fitness physics and inheritances rules.
        </p>
      </div>
      <button className="btn btn-cyan w-full" onClick={onShowcase}>
        ◉ Showcase evolved population (museum mode)
      </button>
    </Shell>
  );
}
function ReportStat({ label, v, sub }: { label: string; v: string; sub?: string }) {
  return (
    <div className="panel-inset p-2">
      <div className="label-tag !text-[8px]">{label}</div>
      <div className="font-display font-bold text-[16px] text-ink-50 tick-num">{v}</div>
      {sub && <div className="text-[8px] tick-num text-ink-400">{sub}</div>}
    </div>
  );
}

// ── About / safeguards ─────────────────────────────────────────────────────
export function AboutModal({ onClose }: { onClose: () => void }) {
  return (
    <Shell title="About — How This Model Works" onClose={onClose}>
      <div className="space-y-3 text-[11px] text-ink-200 leading-relaxed">
        <p>
          <strong className="text-amber-glow">MORPHOGRAV</strong> asks a hypothetical question: if a human population lived for thousands of generations under different gravity, atmosphere and terrain, how might natural selection reshape body proportions, movement, strength and metabolism?
        </p>
        <div className="grid grid-cols-2 gap-2">
          <div className="panel-inset p-2.5">
            <div className="label-tag !text-moss-ok mb-1">What this model simulates</div>
            <p className="text-[10px]">
              Evolution across generations: heritable variation → differential survival &amp; reproduction → shifting gene frequencies. 39 continuous quantitative traits are inherited from two parents with recombination and mutation.
            </p>
          </div>
          <div className="panel-inset p-2.5">
            <div className="label-tag !text-coral-warn mb-1">What it does NOT simulate</div>
            <p className="text-[10px]">
              Lifetime acclimation is not genetic adaptation. An individual exposed to high gravity does not evolve — only populations change, across generations. Developmental, pleiotropic and cultural constraints are omitted.
            </p>
          </div>
        </div>
        <div>
          <div className="label-tag mb-1">The mechanism (shown live in the right panel)</div>
          <div className="flex items-center gap-1 flex-wrap font-display text-[10px] uppercase tracking-wider">
            {["Variation", "Heritability", "Environmental selection", "Differential reproduction", "Generational change"].map((s, i) => (
              <span key={s} className="flex items-center gap-1">
                <span className="panel-inset px-2 py-1 text-cyan-data">{s}</span>
                {i < 4 && <span className="text-amber-glow">→</span>}
              </span>
            ))}
          </div>
        </div>
        <p className="text-[10px]">
          Fitness is computed per individual from physics-like costs: skeletal load = body weight ÷ structural support capacity; locomotion cost scales with weight, distance and gait efficiency (low gravity changes which locomotor traits pay); thermoregulation, oxygen supply and foraging returns complete the energy budget. Nothing prescribes "high gravity ⇒ short humans" — morphology emerges from those pressures plus inheritance, drift and events.
        </p>
        <p className="text-[10px] p-2 rounded border border-coral-warn/40 bg-coral-warn/10 text-coral-warn/90">
          ⚠ Speculative computational model — not a prediction of actual human evolution.
        </p>
      </div>
    </Shell>
  );
}

export { BASELINE_GENES, baselineDerived };
