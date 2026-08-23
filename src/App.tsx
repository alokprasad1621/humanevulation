import { useEffect, useRef, useState } from "react";
import {
  createPopulation, runGenerations, meanGenes, derive, traitTrends, ancestry,
  baselineDerived,
  type Population,
} from "./sim/engine";
import type { PopRenderData as PRD } from "./three/scene";
import { EvolutionScene, MAX_RENDER, type CameraMode } from "./three/scene";
import {
  DEFAULT_ENV, DEFAULT_PARAMS, POP_COLORS, POP_NAMES, TRAITS, T, BASELINE_GENES as baselineGenesArr,
  randomEnvironment, type Environment, type SimParams, type Scenario,
} from "./sim/traits";
import LeftPanel from "./components/LeftPanel";
import RightPanel, { type SelSnap } from "./components/RightPanel";
import BottomPanel from "./components/BottomPanel";
import { AnatomyModal, LabModal, ExperimentsModal, ReportModal, AboutModal, type AnatomySource, type SavedExp } from "./components/Modals";
import { Icon } from "./components/ui";

type ModalKind = "none" | "anatomy" | "lab" | "experiments" | "report" | "about";

export default function App() {
  // ── persistent simulation state (refs) ──
  const initRef = useRef<Population[] | null>(null);
  if (!initRef.current) {
    initRef.current = [createPopulation(POP_NAMES[0], POP_COLORS[0], { ...DEFAULT_ENV }, { ...DEFAULT_PARAMS }, 20260117)];
  }
  const popsRef = useRef<Population[]>(initRef.current);
  const runningRef = useRef(false);
  const speedRef = useRef(10);
  const runToRef = useRef(false);
  const museumRef = useRef({ on: false, idx: 0, playing: false });
  const scrubRef = useRef<number | null>(null);
  const heatmapRef = useRef(false);
  const forceSyncRef = useRef(true);
  const syncMapRef = useRef<Map<string, Uint32Array>>(new Map());
  const sceneRef = useRef<EvolutionScene | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const envSeedRef = useRef(7);

  // ── UI state ──
  const [tick, setTick] = useState(0);
  const [activeId, setActId] = useState(initRef.current[0].id);
  const activeIdRef = useRef(activeId);
  const setActiveId = (id: string) => { activeIdRef.current = id; setActId(id); };
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(10);
  const [modal, setModal] = useState<ModalKind>("none");
  const [sel, setSel] = useState<SelSnap | null>(null);
  const [museum, setMuseum] = useState(false);
  const [scrubIdx, setScrubIdx] = useState<number | null>(null);
  const [heatmap, setHeatmap] = useState(false);
  const [camMode, setCamMode] = useState<CameraMode>("orbit");
  const [saved, setSaved] = useState<SavedExp[]>(() => {
    try { return JSON.parse(localStorage.getItem("morphograv_exp") ?? "[]"); } catch { return []; }
  });
  const [toast, setToast] = useState<string | null>(null);

  const pops = popsRef.current;
  const active = pops.find((p) => p.id === activeId) ?? pops[0];

  const say = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2600); };

  // ── scene bootstrap ──
  useEffect(() => {
    if (!canvasRef.current) return;
    const sc = new EvolutionScene(canvasRef.current);
    sceneRef.current = sc;
    forceSyncRef.current = true;
    return () => { sc.dispose(); sceneRef.current = null; };
  }, []);

  // ── main loop ──
  useEffect(() => {
    let raf = 0, frame = 0, lastUi = 0, lastT = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - lastT) / 1000);
      lastT = now;
      frame++;
      const sc = sceneRef.current;

      if (museumRef.current.on && museumRef.current.playing) {
        const h = activePop().history;
        museumRef.current.idx += dt * Math.max(4, h.length / 42);
        if (museumRef.current.idx >= h.length - 1) { museumRef.current.idx = h.length - 1; museumRef.current.playing = false; }
        const i = Math.floor(museumRef.current.idx);
        setScrubIdx(i);
        sc?.setOverride(h[i].genes);
      }

      if (runToRef.current) {
        const p = activePop();
        const rem = p.params.targetGen - p.generation;
        if (rem <= 0 || p.extinct) {
          runToRef.current = false;
          maybeReport(p);
        } else {
          runGenerations(p, Math.min(rem, 350));
        }
        forceSyncRef.current = true;
      } else if (runningRef.current && !museumRef.current.on) {
        const all = popsRef.current;
        const total = all.reduce((s, p) => s + (p.extinct ? 0 : p.N), 0);
        let gens = speedRef.current;
        if (total * gens > 230000) gens = Math.max(1, Math.floor(230000 / Math.max(1, total)));
        for (const p of all) if (!p.extinct) runGenerations(p, gens);
        maybeReport(activePop());
      }

      if (sc && (frame % 14 === 0 || forceSyncRef.current)) {
        syncScene();
        forceSyncRef.current = false;
      }
      if (now - lastUi > 140) { lastUi = now; setTick((t) => t + 1); }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activePop = () => {
    const all = popsRef.current;
    return all.find((p) => p.id === activeIdRef.current) ?? all[0];
  };

  const maybeReport = (p: Population) => {
    if (p.generation >= p.params.targetGen && !p.reported && !p.extinct) {
      p.reported = true;
      setModal("report");
      runningRef.current = false;
      setRunning(false);
    }
  };

  // ── scene sync ──
  const syncScene = () => {
    const sc = sceneRef.current;
    if (!sc) return;
    const all = popsRef.current;
    const datas: PRD[] = [];
    const envs = new Map<string, Environment>();
    syncMapRef.current = new Map();
    const hidden = museumRef.current.on || scrubRef.current !== null;
    if (!hidden) {
      for (const p of all) {
        envs.set(p.id, p.env);
        if (p.N === 0) continue;
        const count = Math.min(p.N, MAX_RENDER);
        const stride = Math.max(1, Math.floor(p.N / count));
        const mapIdx = new Uint32Array(count);
        const genes = new Float32Array(count * TRAITS.length);
        const fitness = new Float32Array(count);
        const speeds = new Float32Array(count);
        const jumpH = new Float32Array(count);
        const legLens = new Float32Array(count);
        let maxFit = 1e-6;
        for (let i = 0; i < count; i++) {
          const real = Math.min(p.N - 1, i * stride);
          mapIdx[i] = real;
          genes.set(p.genes.subarray(real * TRAITS.length, (real + 1) * TRAITS.length), i * TRAITS.length);
          if (p.fit[real] > maxFit) maxFit = p.fit[real];
        }
        for (let i = 0; i < count; i++) {
          const d = derive(genes.subarray(i * TRAITS.length, (i + 1) * TRAITS.length), p.env, 1);
          speeds[i] = d.walkSpeed;
          jumpH[i] = Math.min(3, d.jumpH);
          legLens[i] = d.legLen;
          fitness[i] = p.fit[mapIdx[i]] / maxFit;
        }
        syncMapRef.current.set(p.id, mapIdx);
        datas.push({ popId: p.id, color: p.color, genes, count, mapIdx, fitness, speeds, jumpH, legLens, gravity: p.env.gravity });
      }
    }
    sc.sync(datas, envs, envSeedRef.current);
    const ovr = scrubRef.current !== null || museumRef.current.on ? museumOverrideGenes() : null;
    sc.setOverride(ovr);
    sc.setHeatmap(heatmapRef.current);
  };

  const museumOverrideGenes = (): number[] | null => {
    const p = activePop();
    const idx = scrubRef.current ?? Math.floor(museumRef.current.idx);
    const h = p.history;
    if (!h.length) return null;
    return h[Math.max(0, Math.min(h.length - 1, idx))].genes;
  };

  // ── handlers ──
  const patchEnv = (patch: Partial<Environment>) => {
    Object.assign(activePop().env, patch);
    activePop().reported = false;
    forceSyncRef.current = true;
    setTick((t) => t + 1);
  };
  const patchParams = (patch: Partial<SimParams>) => {
    Object.assign(activePop().params, patch);
    setTick((t) => t + 1);
  };

  const launchScenario = (s: Scenario) => {
    if (s.id === 7) { setModal("lab"); return; }
    const seed = Math.floor(Math.random() * 1e9);
    const env = s.id === 10 ? randomEnvironment(seedRng(seed)) : { ...DEFAULT_ENV, ...s.env };
    const params = { ...DEFAULT_PARAMS, ...s.params };
    const pop = createPopulation(POP_NAMES[0], POP_COLORS[0], env, params, seed);
    popsRef.current = [pop];
    setActiveId(pop.id);
    setSel(null);
    resetView();
    forceSyncRef.current = true;
    say(`Scenario #${String(s.id).padStart(2, "0")} "${s.name}" launched`);
  };
  const seedRng = (seed: number) => {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const launchLab = (gravs: number[]) => {
    const seed = Math.floor(Math.random() * 1e9);
    const base = { ...activePop().env };
    const founder = createPopulation("founder", "#ffffff", base, { ...activePop().params }, seed);
    const newPops = gravs.map((g, i) => {
      const env = { ...base, gravity: Math.round(g * 100) / 100 };
      return createPopulation(POP_NAMES[i], POP_COLORS[i], env, { ...founder.params }, seed + i + 1, founder.genes);
    });
    popsRef.current = newPops;
    setActiveId(newPops[0].id);
    setSel(null);
    resetView();
    envSeedRef.current = seed % 100;
    forceSyncRef.current = true;
    say(`Founder population forked into ${newPops.length} gravity worlds`);
  };

  const addPopulation = () => {
    const all = popsRef.current;
    if (all.length >= 6) { say("Maximum of 6 parallel populations"); return; }
    const i = all.length;
    const seed = Math.floor(Math.random() * 1e9);
    const p = createPopulation(POP_NAMES[i], POP_COLORS[i], { ...activePop().env }, { ...activePop().params }, seed);
    all.push(p);
    setActiveId(p.id);
    forceSyncRef.current = true;
    say(`${POP_NAMES[i]} seeded`);
  };

  const resetView = () => {
    museumRef.current = { on: false, idx: 0, playing: false };
    setMuseum(false);
    scrubRef.current = null;
    setScrubIdx(null);
    runningRef.current = false;
    setRunning(false);
    runToRef.current = false;
  };

  const reseed = () => {
    const p = activePop();
    const founder = new Float32Array(p.params.popSize * TRAITS.length);
    for (let i = 0; i < p.params.popSize; i++)
      for (let t = 0; t < TRAITS.length; t++) founder[i * TRAITS.length + t] = p.initialGenes[t];
    const np = createPopulation(p.name, p.color, { ...p.env }, { ...p.params }, Math.floor(Math.random() * 1e9), founder);
    popsRef.current = popsRef.current.map((x) => (x.id === p.id ? np : x));
    setActiveId(np.id);
    setSel(null);
    forceSyncRef.current = true;
    say("Population reseeded from founder genome");
  };

  const persistSaved = (list: SavedExp[]) => {
    setSaved(list);
    try { localStorage.setItem("morphograv_exp", JSON.stringify(list)); } catch { /* ignore */ }
  };
  const saveExp = (name: string) => {
    const p = activePop();
    const last = p.history[p.history.length - 1];
    const d = derive(last.genes, p.env);
    const exp: SavedExp = {
      id: "e" + Date.now(), name, date: new Date().toLocaleDateString(),
      env: { ...p.env }, params: { ...p.params }, generation: p.generation,
      popSize: p.N, finalGenes: meanGenes(p),
      stats: { height: d.height, mass: d.mass, boneDens: last.genes[T.boneDens], muscleMass: last.genes[T.muscleMass], survival: last.surv, diversity: last.diversity, cot: d.cot },
    };
    persistSaved([...saved, exp]);
    say(`"${name}" saved (${p.generation.toLocaleString()} generations)`);
  };
  const loadExp = (e: SavedExp) => {
    const seed = Math.floor(Math.random() * 1e9);
    const fg = new Float32Array(e.params.popSize * TRAITS.length);
    for (let i = 0; i < e.params.popSize; i++)
      for (let t = 0; t < TRAITS.length; t++) fg[i * TRAITS.length + t] = e.finalGenes[t];
    const p = createPopulation(e.name, POP_COLORS[popsRef.current.length % 6], e.env, e.params, seed, fg);
    p.generation = e.generation;
    popsRef.current = [...popsRef.current, p].slice(-6);
    setActiveId(p.id);
    forceSyncRef.current = true;
    setModal("none");
    say(`"${e.name}" restored at generation ${e.generation.toLocaleString()}`);
  };

  const onScrub = (idx: number | null) => {
    scrubRef.current = idx;
    setScrubIdx(idx);
    if (idx !== null) {
      museumRef.current.on = false;
      museumRef.current.playing = false;
      setMuseum(false);
      sceneRef.current?.setOverride(museumOverrideGenesAt(idx));
    } else {
      sceneRef.current?.setOverride(null);
    }
    forceSyncRef.current = true;
  };
  const museumOverrideGenesAt = (idx: number): number[] | null => {
    const h = activePop().history;
    if (!h.length) return null;
    return h[Math.max(0, Math.min(h.length - 1, idx))].genes;
  };
  const onMuseum = (v: boolean) => {
    if (v) {
      museumRef.current = { on: true, idx: 0, playing: true };
      scrubRef.current = null;
      setMuseum(true);
      setScrubIdx(0);
      say("Museum mode — replaying evolutionary history");
    } else {
      museumRef.current = { on: false, idx: 0, playing: false };
      setMuseum(false);
      setScrubIdx(null);
      sceneRef.current?.setOverride(null);
      forceSyncRef.current = true;
    }
  };

  const setCam = (m: CameraMode) => {
    setCamMode(m);
    const sc = sceneRef.current;
    if (!sc) return;
    sc.cameraMode = m;
    if (m === "follow" || m === "fp") {
      sc.follow = sel && sel.popId === active.id ? { popId: sel.popId, idx: sel.drawIdx } : { popId: active.id, idx: 0 };
    } else {
      sc.follow = null;
      if (m === "top") sc.topView();
    }
  };

  const onCanvasClick = (e: React.MouseEvent) => {
    const sc = sceneRef.current;
    if (!sc || e.detail > 1) return;
    const hit = sc.pick(e.clientX, e.clientY);
    if (!hit || hit.popId === "__museum__") { setSel(null); sc.setHighlight(null, 0); return; }
    const map = syncMapRef.current.get(hit.popId);
    const pop = popsRef.current.find((p) => p.id === hit.popId);
    if (!map || !pop) return;
    const real = map[hit.drawIdx];
    const genes = Array.from(pop.genes.subarray(real * TRAITS.length, (real + 1) * TRAITS.length));
    const d = derive(genes, pop.env, 1);
    const snap: SelSnap = {
      popId: pop.id, drawIdx: hit.drawIdx, id: pop.ids[real], gen: pop.generation,
      age: Math.round(pop.age[real]), fitness: pop.fit[real], parA: pop.parA[real],
      parB: pop.parB[real], offspring: pop.off[real], d, genes,
      lineage: ancestry(pop, pop.ids[real], 5),
    };
    setSel(snap);
    sc.setHighlight(hit.popId, hit.drawIdx);
    setActiveId(pop.id);
  };

  const anatomySources = (): AnatomySource[] => {
    const srcs: AnatomySource[] = [{ label: "Baseline modern human", genes: [...baselineGenes()], color: "#c8dde0" }];
    for (const p of popsRef.current) {
      const last = p.history[p.history.length - 1];
      srcs.push({ label: `${p.name} · mean @ g${p.generation.toLocaleString()}`, genes: last ? [...last.genes] : meanGenes(p), color: p.color });
      srcs.push({ label: `${p.name} · generation 0`, genes: [...p.initialGenes], color: p.color });
    }
    if (sel) srcs.push({ label: `Individual #${sel.id}`, genes: [...sel.genes], color: "#ffb454" });
    return srcs;
  };
  const baselineGenes = () => {
    // imported shim re-export
    return baselineGenesArr;
  };

  const trends = traitTrends(active);
  const lastH = active.history[active.history.length - 1];
  const avgDerived = derive(lastH?.genes ?? active.initialGenes, active.env, 1);
  const fps = Math.round(sceneRef.current?.fps ?? 60);

  return (
    <div className="h-screen flex flex-col bg-ink-950 text-ink-50 select-none overflow-hidden">
      {/* ── Top bar ── */}
      <header className="h-[46px] shrink-0 flex items-center gap-3 px-3 border-b border-ink-700 bg-ink-900">
        <div className="flex items-center gap-2">
          <svg width="24" height="24" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="4.2" fill="none" stroke="#ffb454" strokeWidth="1.6" />
            <ellipse cx="12" cy="12" rx="10" ry="4.4" fill="none" stroke="#53d8e8" strokeWidth="1.2" transform="rotate(-18 12 12)" />
            <circle cx="20.2" cy="8.6" r="1.6" fill="#53d8e8" />
          </svg>
          <div className="leading-none">
            <div className="font-display font-bold text-[15px] tracking-[0.22em] text-ink-50">MORPHO<span className="text-amber-glow">GRAV</span></div>
            <div className="text-[8px] tracking-[0.3em] uppercase text-ink-400 mt-0.5">comparative evolution laboratory</div>
          </div>
        </div>
        <button onClick={() => setModal("about")}
          className="chip !text-[9px] !py-1 border-coral-warn/50 text-coral-warn/90 hover:!text-coral-warn">
          ⚠ Speculative computational model — not a prediction of actual human evolution
        </button>

        <div className="flex-1 flex items-center gap-1 justify-center overflow-x-auto">
          {pops.map((p) => (
            <button key={p.id} onClick={() => { setActiveId(p.id); setSel(null); forceSyncRef.current = true; }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-[10px] tick-num transition-all whitespace-nowrap ${
                p.id === active.id ? "border-ink-300 bg-ink-800 text-ink-50" : "border-ink-700 text-ink-300 hover:border-ink-400"}`}>
              <span className="w-2 h-2 rounded-full" style={{ background: p.color, opacity: p.extinct ? 0.3 : 1 }} />
              {p.name.replace("Population ", "Pop ")}
              <span className="text-ink-400">{p.extinct ? "☠" : p.N.toLocaleString()}</span>
              <span className="text-ink-400">g{p.generation >= 1000 ? (p.generation / 1000).toFixed(1) + "k" : p.generation}</span>
            </button>
          ))}
          <button className="chip" onClick={addPopulation} title="Add parallel population (multiple planets)">+</button>
        </div>

        <div className="flex items-center gap-1">
          <button className="btn btn-cyan" onClick={() => setModal("lab")}><span className="inline-flex items-center gap-1"><Icon name="split" size={11} />Evolution Lab</span></button>
          <button className="btn" onClick={() => setModal("experiments")}><span className="inline-flex items-center gap-1"><Icon name="save" size={11} />Experiments</span></button>
          <button className="btn" onClick={() => setModal("report")}><span className="inline-flex items-center gap-1"><Icon name="chart" size={11} />Report</span></button>
          <button className="btn" onClick={() => setModal("about")}><span className="inline-flex items-center gap-1"><Icon name="book" size={11} />About</span></button>
        </div>
      </header>

      {/* ── Body ── */}
      <div className="flex-1 flex min-h-0">
        <aside className="w-[280px] shrink-0 border-r border-ink-700 bg-ink-900 p-2 min-h-0">
          <LeftPanel env={active.env} params={active.params} popName={active.name}
            onEnv={patchEnv} onParams={patchParams}
            onScenario={launchScenario}
            onRandomPlanet={() => launchScenario({ id: 10, name: "Random Planet", blurb: "", env: {}, params: { targetGen: 100000 } })} />
        </aside>

        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* viewport */}
          <div className="flex-1 relative min-h-0 scanlines">
            <canvas ref={canvasRef} onClick={onCanvasClick} className="w-full h-full block cursor-crosshair" />

            {/* HUD top-left */}
            <div className="absolute top-2 left-2 panel px-2.5 py-1.5 pointer-events-none">
              <div className="flex items-center gap-3 text-[10px] tick-num">
                <span className="text-amber-glow font-display font-bold text-[13px]">{active.env.gravity.toFixed(2)} g</span>
                <span className="text-ink-200">{active.env.temperature}°C</span>
                <span className="text-ink-200">{active.env.oxygen}% O₂</span>
                <span className="text-ink-200">{active.env.pressure} atm</span>
                <span className="text-cyan-data capitalize">{active.env.terrain}</span>
              </div>
              {active.event && (
                <div className="text-[9px] text-coral-warn mt-0.5 flex items-center gap-1">
                  <Icon name="alert" size={10} />{active.event.label} · {active.event.remaining} gens left
                </div>
              )}
            </div>

            {/* HUD top-right: camera + view tools */}
            <div className="absolute top-2 right-2 flex flex-col gap-1 items-end">
              <div className="flex gap-1">
                {([["orbit", "Orbit"], ["top", "Top"], ["follow", "Follow"], ["fp", "1st-person"]] as [CameraMode, string][]).map(([m, l]) => (
                  <button key={m} className={`chip ${camMode === m ? "chip-on" : ""}`} onClick={() => setCam(m)}>{l}</button>
                ))}
                <button className={`chip ${heatmap ? "chip-on" : ""}`} onClick={() => {
                  const v = !heatmap; setHeatmap(v); heatmapRef.current = v; forceSyncRef.current = true;
                }}>fitness heatmap</button>
              </div>
              <div className="tick-num text-[9px] text-ink-400 panel px-2 py-0.5">{fps} fps · {Math.min(active.N, MAX_RENDER)}/{active.N} rendered</div>
            </div>

            {/* museum / scrub banner */}
            {(museum || scrubIdx !== null) && (
              <div className="absolute top-12 left-1/2 -translate-x-1/2 panel px-4 py-1.5 text-center">
                <span className="font-display font-bold text-[12px] tracking-[0.25em] text-cyan-data uppercase">
                  {museum ? "◉ Museum mode" : "◷ Time scrub"}
                </span>
                <span className="tick-num text-[11px] text-ink-200 ml-2">
                  Generation {(scrubIdx !== null ? active.history[Math.min(scrubIdx, active.history.length - 1)]?.gen : active.history[Math.floor(museumRef.current.idx)]?.gen)?.toLocaleString()}
                </span>
              </div>
            )}

            {/* extinct overlay */}
            {active.extinct && (
              <div className="absolute inset-0 flex items-center justify-center bg-ink-950/60">
                <div className="panel p-6 text-center rise-in">
                  <div className="font-display font-bold text-[22px] tracking-[0.3em] text-coral-warn">EXTINCTION</div>
                  <p className="text-[11px] text-ink-300 mt-1 mb-3 max-w-[300px]">
                    {active.name} died out at generation {active.generation.toLocaleString()}. Selection pressures exceeded the population's adaptive capacity.
                  </p>
                  <button className="btn btn-amber" onClick={reseed}>↻ Reseed from founder genome</button>
                </div>
              </div>
            )}

            {/* hint */}
            <div className="absolute bottom-2 left-2 text-[9px] text-ink-400 tick-num pointer-events-none">
              click a human to inspect · drag to orbit · scroll to zoom
            </div>
          </div>

          {/* bottom: timeline + graphs */}
          <div className="h-[236px] shrink-0 border-t border-ink-700 bg-ink-900 p-2 min-h-0">
            <BottomPanel
              pop={active} running={running} speed={speed} museum={museum} scrubIdx={scrubIdx}
              onPlayPause={() => {
                if (active.extinct) { say("Population extinct — reseed first"); return; }
                const v = !runningRef.current;
                runningRef.current = v; setRunning(v);
                if (v) { museumRef.current.playing = false; }
              }}
              onStep={(n) => { if (!active.extinct) { runGenerations(active, n); maybeReport(active); forceSyncRef.current = true; setTick((t) => t + 1); } }}
              onSpeed={(s) => { speedRef.current = s; setSpeed(s); }}
              onRunTo={() => { if (!active.extinct) { runToRef.current = true; museumRef.current.playing = false; say(`Running to generation ${active.params.targetGen.toLocaleString()}…`); } }}
              onScrub={onScrub}
              onMuseum={onMuseum}
            />
          </div>
        </main>

        <aside className="w-[312px] shrink-0 border-l border-ink-700 bg-ink-900 p-2 min-h-0">
          <RightPanel
            pop={active} trends={trends} derived={avgDerived} sel={sel} baseline={baselineDerived()}
            onOpenAnatomy={() => setModal("anatomy")}
            onFollowSel={() => { if (sel) { setCam("follow"); } }}
            onClearSel={() => { setSel(null); sceneRef.current?.setHighlight(null, 0); }}
            onInspectGene={() => {}}
          />
        </aside>
      </div>

      {/* toast */}
      {toast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 panel px-4 py-2 text-[11px] text-amber-glow font-display tracking-wider z-50 rise-in">
          {toast}
        </div>
      )}

      {/* modals */}
      {modal === "anatomy" && (
        <AnatomyModal sources={anatomySources()}
          initial={sel
            ? [{ label: "Baseline modern human", genes: [...baselineGenes()], color: "#c8dde0" }, { label: `Individual #${sel.id}`, genes: [...sel.genes], color: "#ffb454" }, { label: `${active.name} · mean`, genes: lastH ? [...lastH.genes] : meanGenes(active), color: active.color }]
            : [{ label: "Baseline modern human", genes: [...baselineGenes()], color: "#c8dde0" }, { label: `${active.name} · generation 0`, genes: [...active.initialGenes], color: active.color }, { label: `${active.name} · mean @ g${active.generation.toLocaleString()}`, genes: lastH ? [...lastH.genes] : meanGenes(active), color: active.color }]}
          onClose={() => setModal("none")} />
      )}
      {modal === "lab" && <LabModal onClose={() => setModal("none")} onLaunch={launchLab} />}
      {modal === "experiments" && (
        <ExperimentsModal pops={pops} saved={saved} onSave={saveExp} onLoad={loadExp}
          onDelete={(id) => persistSaved(saved.filter((e) => e.id !== id))}
          onDuplicate={(e) => persistSaved([...saved, { ...e, id: "e" + Date.now(), name: e.name + " (copy)", date: new Date().toLocaleDateString() }])}
          onClose={() => setModal("none")} />
      )}
      {modal === "report" && (
        <ReportModal pop={active} derived={avgDerived} onClose={() => setModal("none")}
          onShowcase={() => {
            setModal("none");
            scrubRef.current = active.history.length - 1;
            museumRef.current = { on: true, idx: active.history.length - 1, playing: false };
            setMuseum(true);
            setScrubIdx(active.history.length - 1);
            sceneRef.current?.setOverride(museumOverrideGenesAt(active.history.length - 1));
            forceSyncRef.current = true;
          }} />
      )}
      {modal === "about" && <AboutModal onClose={() => setModal("none")} />}
    </div>
  );
}

