// ─── MorphoGrav evolution engine ──────────────────────────────────────────
// Continuous quantitative genetics + physics-based fitness. Outcomes are not
// hard-coded: fitness emerges from structural loading, energy budgets,
// thermoregulation, oxygen supply and foraging physics each generation.

import {
  TRAITS, T, TRAIT_COUNT, TERRAINS, BASELINE_GENES,
  type Environment, type SimParams, type TerrainDef,
} from "./traits";

// ── RNG ────────────────────────────────────────────────────────────────────
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Derived phenotype (physics profile) ───────────────────────────────────
export interface Derived {
  height: number; mass: number; legLen: number; torsoLen: number; headLen: number;
  armLen: number; shoulderW: number; hipW: number; footLen: number;
  limbR: number; torsoR: number; headR: number;
  weight: number; loadRatio: number; bmr: number; actCost: number; maint: number;
  thermo: number; intake: number; balance: number; o2margin: number;
  walkSpeed: number; runSpeed: number; jumpH: number; cot: number;
  survival: number; children: number; fitness: number;
  thighL: number; calfL: number; upperL: number; foreL: number;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const g01 = (genes: ArrayLike<number>, k: string) => genes[T[k]] / 100;

export function getTerrain(id: string): TerrainDef {
  return TERRAINS.find((t) => t.id === id) ?? TERRAINS[0];
}

export function derive(
  genes: ArrayLike<number>, env: Environment,
  foodCompete = 1, eventMort = 1
): Derived {
  const terrain = getTerrain(env.terrain);
  const g = env.gravity;

  // ── anatomy ──
  const height = 1.15 + 1.1 * g01(genes, "height");
  const legFrac = 0.42 + 0.16 * g01(genes, "legRatio");
  const legLen = height * legFrac * (0.82 + 0.32 * g01(genes, "legLen"));
  const headLen = height * (0.1 + 0.055 * g01(genes, "headRatio"));
  const torsoLen = Math.max(0.2, height * (0.82 + 0.3 * g01(genes, "torsoLen")) * (1 - legFrac) - headLen * 0.6);
  const armLen = height * (0.26 + 0.12 * g01(genes, "armRatio")) * (0.8 + 0.4 * g01(genes, "armLen"));
  const shoulderW = 0.26 + 0.3 * g01(genes, "shoulderW");
  const hipW = 0.2 + 0.24 * g01(genes, "hipW");
  const limbR = 0.03 + 0.052 * g01(genes, "muscleMass") + 0.014 * g01(genes, "boneThick");
  const torsoR = shoulderW * 0.46 * (1 + 0.42 * g01(genes, "fatStore")) * (0.85 + 0.3 * g01(genes, "torsoLen"));
  const headR = headLen * 0.56;
  const footLen = (0.14 + 0.15 * g01(genes, "footSize")) * (0.7 + 0.6 * g01(genes, "footRatio")) * (height / 1.74);
  const thighL = legLen * 0.54, calfL = legLen * 0.46;
  const upperL = armLen * 0.54, foreL = armLen * 0.46;

  // ── mass ──
  const sizeF = Math.pow(height / 1.744, 2.7);
  const widthF = (shoulderW / 0.41 + hipW / 0.32) / 2;
  const comp = 0.62 + 0.62 * g01(genes, "muscleMass") + 0.22 * g01(genes, "boneDens") + 0.5 * g01(genes, "fatStore");
  const mass = 49 * sizeF * widthF * comp;
  const weight = mass * 9.81 * g;

  // ── structural loading vs skeletal support ──
  const support = 3400
    * (0.4 + 0.6 * g01(genes, "boneDens"))
    * (0.4 + 0.6 * g01(genes, "boneThick"))
    * (0.5 + 0.5 * g01(genes, "jointRob"))
    * (0.6 + 0.4 * g01(genes, "spineStr"))
    * Math.pow(height / 1.744, 2);
  const loadRatio = weight / support;

  // ── energy budget (eu/day) ──
  const bmr = 4200 * Math.pow(mass / 62, 0.72) * (0.7 + 0.6 * g01(genes, "basalMet"));
  const food01 = clamp(env.food / 100, 0, 1) * terrain.foodMod;
  const dist = 3 + 9.5 * (1 - clamp(food01, 0.08, 1)); // scarce food → travel farther
  const terrEff = terrainSkill(genes, terrain);
  const lowG = clamp((0.75 - g) / 0.6, 0, 1); // below ~0.75g locomotion shifts toward bounding
  const strideGait = (0.35 + 0.65 * g01(genes, "walkEff"))
    * (0.7 + 0.3 * g01(genes, "muscleEff"))
    * (0.55 + 0.45 * g01(genes, "fatigueRes"))
    * (0.72 + 0.5 * terrEff);
  const boundEff = (0.3 + 0.7 * (0.6 * g01(genes, "jump") + 0.4 * g01(genes, "balance")))
    * (0.7 + 0.3 * g01(genes, "muscleEff"));
  const effWalk = (strideGait * (1 - lowG) + boundEff * lowG) * (g > 1 ? 1 / (0.72 + 0.28 * g) : 1);
  const climbLoad = terrain.climb * weight * (1.9 - 0.9 * g01(genes, "muscleStr")) * (1.25 - 0.45 * g01(genes, "balance"));
  const actCost = (dist * 1000 * weight * 0.00035) / Math.max(0.15, effWalk) + climbLoad * 2.2 * (0.5 + 0.5 * terrain.rough);
  const maint = mass * (0.25 + 0.85 * g01(genes, "muscleMass")) * 3.1
    + mass * (g01(genes, "boneDens") + g01(genes, "boneThick")) * 1.15
    + mass * 0.4 * (0.5 + 0.5 * g01(genes, "recovery"));
  const insul = 0.55 * g01(genes, "fatStore") + 0.45 * g01(genes, "heatProd");
  const cold = Math.max(0, 19 - env.temperature);
  const heat = Math.max(0, env.temperature - 27);
  const thermo = cold * mass * 0.5 * Math.max(0.12, 1 - 0.8 * insul)
    + heat * mass * 0.62 * (0.35 + 0.65 * insul) * (1.2 - 0.4 * g01(genes, "muscleEff"));

  // ── oxygen supply / demand ──
  const pO2 = (env.pressure * env.oxygen) / 21;
  const supply = pO2
    * (0.45 + 0.55 * (g01(genes, "lungCap") + g01(genes, "breathEff") + g01(genes, "o2Util")) / 3)
    * (0.5 + 0.5 * (g01(genes, "o2Transport") + g01(genes, "circEff") + g01(genes, "bloodVol")) / 3)
    * (0.6 + 0.4 * g01(genes, "heartStr"));
  const demand = Math.pow(mass / 62, 0.72) * (1.15 + 0.55 * (actCost / 3000));
  const o2margin = (supply * 2.35) / demand;

  // ── foraging / intake ──
  const moveSpeed = (1.15 + 1.35 * g01(genes, "maxSpeed"))
    * (g > 1 ? 1 / (0.7 + 0.3 * g) : 1 + 0.2 * (1 - g))
    * (0.75 + 0.45 * g01(genes, "accel"));
  const forage = clamp(
    0.32 * clamp(moveSpeed / 3.2, 0, 1.25)
    + 0.3 * (0.3 + 0.7 * g01(genes, "runEff"))
    + 0.38 * terrEff, 0.05, 1.15);
  const intake = 50000 * food01 * (0.35 + 0.65 * g01(genes, "foodEff")) * forage / foodCompete;
  const balance = intake - bmr - actCost - maint - thermo;

  // ── survival & reproduction ──
  const energyF = clamp(0.5 + 0.5 * Math.tanh((balance + 300) / 1200), 0.02, 1);
  const structF = 1 - clamp(loadRatio - 0.75, 0, 1.25) * 0.75;
  const o2F = Math.pow(clamp(o2margin, 0.04, 1), 0.7);
  const waterF = clamp(env.water / 35, 0.05, 1);
  const survival = clamp(0.985 * energyF * structF * o2F * waterF * eventMort, 0.004, 0.985);
  const surplusF = clamp(Math.tanh((balance - 100) / 900), 0, 1);
  const children = 2.1 * clamp(env.food / 70, 0.2, 1.6) * (0.3 + 0.7 * surplusF) * (0.55 + 0.45 * g01(genes, "energyRes"));

  // ── locomotion physics (for display & selection) ──
  const walkSpeed = moveSpeed;
  const runSpeed = moveSpeed * (1.55 + 0.95 * g01(genes, "runEff"));
  const vJump = (1.55 + 1.65 * g01(genes, "muscleStr")) * Math.sqrt(62 / mass) * (0.72 + 0.5 * g01(genes, "jump"));
  const jumpH = (vJump * vJump) / (2 * 9.81 * g);
  const cot = actCost / (mass * dist); // eu per kg per km

  return {
    height, mass, legLen, torsoLen, headLen, armLen, shoulderW, hipW, footLen,
    limbR, torsoR, headR, weight, loadRatio, bmr, actCost, maint, thermo,
    intake, balance, o2margin, walkSpeed, runSpeed, jumpH, cot,
    survival, children, fitness: 0, thighL, calfL, upperL, foreL,
  };
}

function terrainSkill(genes: ArrayLike<number>, terrain: TerrainDef): number {
  const w: Record<string, number> = {
    plains: 0.55 * g01(genes, "walkEff") + 0.25 * g01(genes, "fatigueRes") + 0.2 * g01(genes, "legRatio"),
    mountains: 0.4 * g01(genes, "muscleStr") + 0.25 * g01(genes, "balance") + 0.2 * g01(genes, "jump") + 0.15 * g01(genes, "spineStr"),
    rocky: 0.4 * g01(genes, "balance") + 0.25 * g01(genes, "footSize") + 0.2 * g01(genes, "jointRob") + 0.15 * g01(genes, "footRatio"),
    forest: 0.35 * g01(genes, "accel") + 0.3 * g01(genes, "balance") + 0.2 * g01(genes, "jump") + 0.15 * g01(genes, "armRatio"),
    desert: 0.4 * g01(genes, "walkEff") + 0.3 * g01(genes, "fatigueRes") + 0.15 * g01(genes, "energyRes") + 0.15 * g01(genes, "foodEff"),
    caves: 0.4 * g01(genes, "balance") + 0.3 * g01(genes, "armRatio") + 0.15 * g01(genes, "armLen") + 0.15 * g01(genes, "jointRob"),
    highland: 0.4 * g01(genes, "fatigueRes") + 0.3 * g01(genes, "balance") + 0.3 * g01(genes, "muscleEff"),
    wetland: 0.4 * g01(genes, "legRatio") + 0.3 * g01(genes, "legLen") + 0.15 * g01(genes, "balance") + 0.15 * g01(genes, "armLen"),
  };
  return clamp(w[terrain.id] ?? 0.5, 0, 1);
}

// ── Population ─────────────────────────────────────────────────────────────
export interface HistEntry {
  gen: number; n: number; births: number; deaths: number; surv: number;
  meanFit: number; diversity: number; energyBal: number; heightM: number;
  massKg: number; selDiff: number; cot: number; genes: number[];
}
export interface PopEvent { gen: number; label: string; }

export interface Population {
  id: string; name: string; color: string; seed: number;
  env: Environment; params: SimParams;
  N: number; cap: number;
  genes: Float32Array; age: Float32Array; fit: Float32Array; bal: Float32Array;
  sp: Float32Array; chd: Float32Array;
  ids: Int32Array; parA: Int32Array; parB: Int32Array; off: Int32Array;
  generation: number; nextId: number;
  history: HistEntry[]; eventLog: PopEvent[];
  event: { type: string; label: string; remaining: number } | null;
  extinct: boolean; shiftDone: boolean;
  registry: Map<number, { gen: number; a: number; b: number }>;
  initialGenes: number[];
  rng: () => number;
  gauss: () => number;
  reported: boolean;
}

let popCounter = 0;

export function createPopulation(
  name: string, color: string, env: Environment, params: SimParams,
  seed: number, founderGenes?: Float32Array
): Population {
  const rng = mulberry32(seed);
  let spare: number | null = null;
  const gauss = () => {
    if (spare !== null) { const v = spare; spare = null; return v; }
    let u = 0, v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    const m = Math.sqrt(-2 * Math.log(u));
    spare = m * Math.sin(2 * Math.PI * v);
    return m * Math.cos(2 * Math.PI * v);
  };
  const cap = Math.max(800, Math.round(params.popSize * 2.4));
  const p: Population = {
    id: "pop" + ++popCounter, name, color, seed,
    env: { ...env }, params: { ...params },
    N: params.popSize, cap,
    genes: new Float32Array(cap * TRAIT_COUNT),
    age: new Float32Array(cap), fit: new Float32Array(cap), bal: new Float32Array(cap),
    sp: new Float32Array(cap), chd: new Float32Array(cap),
    ids: new Int32Array(cap), parA: new Int32Array(cap), parB: new Int32Array(cap),
    off: new Int32Array(cap),
    generation: 0, nextId: 1,
    history: [], eventLog: [], event: null, extinct: false, shiftDone: false,
    registry: new Map(), initialGenes: [], rng, gauss, reported: false,
  };
  const sv = (params.startVariation / 100) * 11;
  for (let i = 0; i < p.N; i++) {
    p.ids[i] = p.nextId++;
    p.parA[i] = 0; p.parB[i] = 0; p.off[i] = 0; p.age[i] = 1 + Math.floor(rng() * 6);
    for (let t = 0; t < TRAIT_COUNT; t++) {
      const base = founderGenes ? founderGenes[i * TRAIT_COUNT + t] : BASELINE_GENES[t];
      p.genes[i * TRAIT_COUNT + t] = clamp(base + gauss() * sv, 2, 98);
    }
  }
  p.initialGenes = meanGenes(p);
  recordHistory(p, 0, 0, 0);
  return p;
}

export function meanGenes(p: Population): number[] {
  const m = new Array(TRAIT_COUNT).fill(0);
  if (p.N === 0) return p.initialGenes.slice();
  for (let i = 0; i < p.N; i++)
    for (let t = 0; t < TRAIT_COUNT; t++) m[t] += p.genes[i * TRAIT_COUNT + t];
  for (let t = 0; t < TRAIT_COUNT; t++) m[t] /= p.N;
  return m;
}

export function geneStd(p: Population): number[] {
  const m = meanGenes(p);
  const s = new Array(TRAIT_COUNT).fill(0);
  for (let i = 0; i < p.N; i++)
    for (let t = 0; t < TRAIT_COUNT; t++) {
      const d = p.genes[i * TRAIT_COUNT + t] - m[t];
      s[t] += d * d;
    }
  for (let t = 0; t < TRAIT_COUNT; t++) s[t] = Math.sqrt(s[t] / Math.max(1, p.N));
  return s;
}

export function diversityOf(stds: number[]): number {
  let s = 0;
  for (let t = 0; t < TRAIT_COUNT; t++) s += Math.min(stds[t] / 14, 1.4);
  return clamp((s / TRAIT_COUNT) * 100, 0, 100);
}

function effEnv(p: Population): { env: Environment; eventMort: number } {
  let env = p.env;
  let eventMort = 1;
  if (p.event) {
    env = { ...env };
    switch (p.event.type) {
      case "drought": env.water = env.water * 0.35; env.food = env.food * 0.8; break;
      case "famine": env.food = env.food * 0.42; break;
      case "cold": env.temperature = env.temperature - 18; break;
      case "heat": env.temperature = env.temperature + 16; break;
      case "disease": eventMort = 0.62; break;
      case "storms": env.food = env.food * 0.75; eventMort = 0.85; break;
    }
  }
  return { env, eventMort };
}

const EVENTS: [string, string][] = [
  ["drought", "Drought — water and vegetation collapse"],
  ["famine", "Food shortage — foraging returns plummet"],
  ["cold", "Cold period — temperatures plunge"],
  ["heat", "Heat period — sustained thermal stress"],
  ["disease", "Pathogen sweep — elevated mortality"],
  ["storms", "Storm season — disruption & losses"],
];

// ── Core generational step ─────────────────────────────────────────────────
export function stepGeneration(p: Population): void {
  if (p.extinct || p.N === 0) { p.extinct = true; return; }
  const { env, eventMort } = effEnv(p);

  // scheduled gravity-shift experiment
  const sh = p.params.gravityShift;
  if (sh && !p.shiftDone && p.generation >= sh.atGen) {
    p.env.gravity = sh.to; p.shiftDone = true;
    p.eventLog.push({ gen: p.generation, label: `⚠ Gravity shift → ${sh.to} g` });
  }

  // environmental events
  if (p.event) {
    p.event.remaining--;
    if (p.event.remaining <= 0) p.event = null;
  } else if (p.env.disasters && p.env.stability !== "stable") {
    const prob = p.env.stability === "variable" ? 0.006 : 0.02;
    if (p.rng() < prob) {
      const [type, label] = EVENTS[Math.floor(p.rng() * EVENTS.length)];
      const dur = 4 + Math.floor(p.rng() * 22);
      p.event = { type, label, remaining: dur };
      p.eventLog.push({ gen: p.generation, label });
      if (type === "storms" && p.rng() < 0.3) p.eventLog.push({ gen: p.generation, label: "Terrain scoured by storms" });
    }
  }
  if (p.eventLog.length > 40) p.eventLog.splice(0, p.eventLog.length - 40);

  const K = Math.max(40, Math.round(p.params.popSize * (0.45 + 0.55 * clamp(env.food / 70, 0.2, 1.3) * clamp(env.water / 60, 0.3, 1.2))));
  const compete = 0.35 + 1.3 * (p.N / K);

  // ── evaluate fitness ──
  let fitSum = 0, balSum = 0, survSum = 0;
  for (let i = 0; i < p.N; i++) {
    const g = p.genes.subarray(i * TRAIT_COUNT, (i + 1) * TRAIT_COUNT);
    const d = derive(g, env, compete, eventMort);
    const age = p.age[i];
    const ageF = age < 1 ? 0.6 : age > 42 ? Math.max(0.05, 1 - (age - 42) * 0.07) : 1;
    const pSurv = clamp(d.survival * ageF, 0.004, 0.985);
    const mature = age >= 1 ? 1 : 0;
    const ageFert = age < 1 ? 0 : age < 18 ? 1 : Math.max(0.12, 1 - (age - 18) * 0.045);
    d.children *= ageFert * p.params.reproRate;
    d.fitness = pSurv * (0.4 + 0.6 * clamp(d.children / 2.4, 0, 1.3)) * (0.75 + 0.25 * mature);
    d.fitness = Math.max(d.fitness, 0.001);
    p.fit[i] = d.fitness; p.bal[i] = d.balance; p.sp[i] = pSurv; p.chd[i] = d.children;
    fitSum += d.fitness; balSum += d.balance; survSum += pSurv;
  }

  // ── survival pass ──
  let survivors = 0;
  for (let i = 0; i < p.N; i++) {
    const pSurv = p.sp[i];
    if (p.rng() < pSurv) {
      if (survivors !== i) {
        p.genes.copyWithin(survivors * TRAIT_COUNT, i * TRAIT_COUNT, (i + 1) * TRAIT_COUNT);
        p.age[survivors] = p.age[i]; p.ids[survivors] = p.ids[i];
        p.parA[survivors] = p.parA[i]; p.parB[survivors] = p.parB[i];
        p.off[survivors] = p.off[i]; p.fit[survivors] = p.fit[i]; p.bal[survivors] = p.bal[i];
      } else {
        p.age[survivors] = p.age[i] + 1;
      }
      if (survivors !== i) p.age[survivors] = p.age[i] + 1;
      survivors++;
    }
  }
  const deaths = p.N - survivors;

  // bottleneck event: instant cull
  if (p.event?.type === "disease" && p.event.remaining === 10 && survivors > 60) {
    survivors = Math.max(40, Math.round(survivors * 0.55));
    p.eventLog.push({ gen: p.generation, label: "Bottleneck — population culled" });
  }

  // ── reproduction (tournament selection + recombination + mutation) ──
  const pressure = p.params.selectionPressure;
  const mRate = (p.params.mutationRate / 100) * 0.16;
  const mSigma = (p.params.mutationStrength / 100) * 6.5;
  let births = 0;
  let parentFitSum = 0, parentCount = 0;
  const maxBirths = Math.max(0, K + Math.round(K * 0.12) - survivors);
  if (survivors >= 2) {
    // count expected offspring among survivors
    for (let i = 0; i < survivors && births < maxBirths * 2.2; i++) {
      const ch = clamp(p.chd[i], 0, 6);
      let n = Math.floor(ch);
      if (p.rng() < ch - n) n++;
      n = Math.min(n, maxBirths - births);
      for (let b = 0; b < n; b++) {
        const a = pickParent(p, survivors, pressure);
        const bIdx = pickParent(p, survivors, pressure);
        parentFitSum += p.fit[a] + p.fit[bIdx]; parentCount += 2;
        const ci = survivors + births;
        for (let t = 0; t < TRAIT_COUNT; t++) {
          let v = p.rng() < 0.5 ? p.genes[a * TRAIT_COUNT + t] : p.genes[bIdx * TRAIT_COUNT + t];
          v = 0.85 * v + 0.15 * (p.rng() < 0.5 ? p.genes[a * TRAIT_COUNT + t] : p.genes[bIdx * TRAIT_COUNT + t]);
          if (p.rng() < mRate) {
            const major = p.rng() < 0.03;
            v += p.gauss() * mSigma * (major ? 4.5 : 1);
          }
          p.genes[ci * TRAIT_COUNT + t] = clamp(v, 2, 98);
        }
        p.ids[ci] = p.nextId++;
        p.parA[ci] = p.ids[a]; p.parB[ci] = p.ids[bIdx];
        p.off[ci] = 0; p.age[ci] = 0; p.fit[ci] = 0; p.bal[ci] = 0;
        p.off[a]++; p.off[bIdx]++;
        p.registry.set(p.ids[ci], { gen: p.generation + 1, a: p.ids[a], b: p.ids[bIdx] });
        births++;
      }
    }
  }
  if (p.registry.size > 25000) {
    const it = p.registry.keys();
    for (let k = 0; k < 5000; k++) { const kk = it.next(); if (kk.done) break; p.registry.delete(kk.value); }
  }

  p.N = survivors + births;
  if (p.N === 0) {
    p.extinct = true;
    p.eventLog.push({ gen: p.generation, label: "☠ Population extinct" });
    recordHistory(p, 0, births, deaths);
    p.generation++;
    return;
  }

  // density pressure already handled by compete; if still over K, starvation cull of least fit
  if (p.N > K * 1.25) {
    const order = Array.from({ length: p.N }, (_, i) => i).sort((x, y) => p.fit[x] - p.fit[y]);
    const cull = p.N - K;
    const dead = new Set(order.slice(0, cull));
    let w = 0;
    for (let i = 0; i < p.N; i++) {
      if (dead.has(i)) continue;
      if (w !== i) {
        p.genes.copyWithin(w * TRAIT_COUNT, i * TRAIT_COUNT, (i + 1) * TRAIT_COUNT);
        p.age[w] = p.age[i]; p.ids[w] = p.ids[i]; p.parA[w] = p.parA[i]; p.parB[w] = p.parB[i];
        p.off[w] = p.off[i]; p.fit[w] = p.fit[i]; p.bal[w] = p.bal[i];
      }
      w++;
    }
    p.N = w;
  }

  p.generation++;
  const selDiff = parentCount > 0 ? parentFitSum / parentCount - fitSum / Math.max(1, p.N + deaths) : 0;
  recordHistory(p, survSum / Math.max(1, p.N - births + deaths), births, deaths, selDiff, balSum / Math.max(1, p.N));
}

function pickParent(p: Population, survivors: number, pressure: number): number {
  let best = Math.floor(p.rng() * survivors);
  let bestF = Math.pow(p.fit[best] + 1e-6, pressure);
  for (let k = 0; k < 2; k++) {
    const c = Math.floor(p.rng() * survivors);
    const f = Math.pow(p.fit[c] + 1e-6, pressure);
    if (f > bestF) { best = c; bestF = f; }
  }
  return best;
}

function recordHistory(p: Population, surv: number, births: number, deaths: number, selDiff = 0, bal = 0): void {
  const mg = meanGenes(p);
  const stds = p.N > 1 ? geneStd(p) : new Array(TRAIT_COUNT).fill(0);
  const div = diversityOf(stds);
  const d = derive(mg, effEnv(p).env);
  p.history.push({
    gen: p.generation, n: p.N, births, deaths, surv,
    meanFit: p.N ? meanArr(p.fit, p.N) : 0, diversity: div, energyBal: bal,
    heightM: d.height, massKg: d.mass, selDiff, cot: d.cot, genes: mg,
  });
  if (p.history.length > 7000) {
    const keep = p.history.filter((_, i) => i % 2 === 1 || i > p.history.length - 400);
    p.history.length = 0;
    p.history.push(...keep);
  }
}

function meanArr(a: Float32Array, n: number): number {
  let s = 0; for (let i = 0; i < n; i++) s += a[i];
  return s / Math.max(1, n);
}

export function runGenerations(p: Population, n: number): void {
  for (let i = 0; i < n; i++) {
    if (p.extinct) break;
    stepGeneration(p);
  }
}

// ── Reporting / interpretation ─────────────────────────────────────────────
export interface TraitTrend {
  idx: number; label: string; group: string; mean: number; std: number;
  delta: number; dir: "up" | "down" | "stable" | "variable";
}

export function traitTrends(p: Population): TraitTrend[] {
  const h = p.history;
  const cur = h.length ? h[h.length - 1].genes : p.initialGenes;
  const back = h.length > 26 ? h[h.length - 26].genes : p.initialGenes;
  const stds = p.N > 1 ? geneStd(p) : new Array(TRAIT_COUNT).fill(0);
  return TRAITS.map((t, i) => {
    const delta = cur[i] - back[i];
    let dir: TraitTrend["dir"] = "stable";
    if (stds[i] > 9.5) dir = "variable";
    else if (delta > 1.1) dir = "up";
    else if (delta < -1.1) dir = "down";
    return { idx: i, label: t.label, group: t.group, mean: cur[i], std: stds[i], delta, dir };
  });
}

const TRAIT_TEXT: Record<string, [string, string]> = {
  boneDens: ["denser, heavier skeletons", "lighter, gracile skeletons"],
  boneThick: ["thicker load-bearing bones", "slender bones"],
  muscleMass: ["greater muscle mass", "reduced muscle mass"],
  muscleStr: ["higher muscular strength", "less peak strength"],
  muscleEff: ["more metabolically economical muscle", "less economical muscle"],
  walkEff: ["more efficient striding gait", "costlier locomotion"],
  runEff: ["better sustained running", "poorer running economy"],
  jump: ["more powerful jumping/bounding", "weaker propulsion"],
  balance: ["sharper balance and stabilization", "less agile stabilization"],
  maxSpeed: ["higher sustainable travel speed", "slower travel"],
  height: ["taller stature", "shorter stature"],
  legRatio: ["longer legs relative to torso", "shorter legs relative to torso"],
  armRatio: ["longer arms relative to torso", "shorter arms"],
  shoulderW: ["broader shoulders", "narrower shoulders"],
  hipW: ["wider hips/pelvis", "narrower pelvis"],
  footSize: ["larger feet", "smaller feet"],
  footRatio: ["larger feet relative to body", "smaller feet relative to body"],
  headRatio: ["larger head-to-body ratio", "smaller head-to-body ratio"],
  torsoLen: ["longer torsos", "shorter torsos"],
  lungCap: ["greater lung capacity", "reduced lung capacity"],
  o2Transport: ["superior blood oxygen transport", "reduced oxygen transport"],
  heartStr: ["stronger cardiovascular output", "lighter cardiovascular load"],
  circEff: ["more efficient circulation", "less efficient circulation"],
  fatStore: ["greater fat storage", "leaner frames"],
  heatProd: ["higher metabolic heat output", "lower heat output"],
  basalMet: ["elevated basal metabolism", "lowered basal metabolism"],
  foodEff: ["better digestive/food efficiency", "poorer food efficiency"],
  jointRob: ["more robust joints", "lighter joints"],
  spineStr: ["stronger spinal support", "lighter spinal loading"],
  fatigueRes: ["greater fatigue resistance", "lower fatigue resistance"],
};

export function interpret(p: Population): string[] {
  const h = p.history;
  if (h.length < 2) return [];
  const first = h[0].genes, last = h[h.length - 1].genes;
  const diffs = TRAITS.map((t, i) => ({ t, i, d: last[i] - first[i] }))
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const out: string[] = [];
  const g = p.env.gravity;
  out.push(
    g > 1.4
      ? `At ${g.toFixed(2)} g, body weight is multiplied ${g.toFixed(1)}×. The model's structural-loading and locomotion-cost terms made skeletal support and movement economy the dominant currencies of fitness.`
      : g < 0.6
        ? `At ${g.toFixed(2)} g, mechanical loading is relaxed. Maintaining muscle and dense bone became metabolically expensive relative to its payoff, while propulsion, reach and stabilization changed value.`
        : `At ${g.toFixed(2)} g, loading stays near the ancestral norm, so selection mostly tuned energy balance, foraging and climate tolerance.`
  );
  for (const { t, i, d } of diffs.slice(0, 6)) {
    const txt = TRAIT_TEXT[t.key];
    if (!txt || Math.abs(d) < 4) continue;
    const pct = ((last[i] - first[i]) / Math.max(1, first[i])) * 100;
    out.push(
      `${t.label} shifted ${d > 0 ? "+" : ""}${d.toFixed(1)} pts (${pct > 0 ? "+" : ""}${pct.toFixed(0)}%) → ${d > 0 ? txt[0] : txt[1]}. ` +
      `In this model that trait altered expected energy intake, expenditure or survival, so carriers left more offspring.`
    );
  }
  out.push(
    "Note: these are trajectories of a simplified quantitative-genetics model. Real evolution is constrained by development, pleiotropy and history this model does not capture."
  );
  return out;
}

export function ancestry(p: Population, id: number, depth: number): { id: number; gen: number }[][] {
  const layers: { id: number; gen: number }[][] = [];
  let frontier = [id];
  for (let d = 0; d < depth; d++) {
    const next: number[] = [];
    for (const nid of frontier) {
      const rec = p.registry.get(nid);
      if (rec) {
        if (rec.a) next.push(rec.a);
        if (rec.b) next.push(rec.b);
      }
    }
    if (next.length === 0) break;
    const uniq = [...new Set(next)];
    layers.push(uniq.slice(0, 12).map((a) => ({ id: a, gen: 0 })));
    frontier = uniq.slice(0, 40);
  }
  return layers;
}

// ── Export helpers ─────────────────────────────────────────────────────────
export function exportCSV(p: Population): string {
  const rows = ["generation,population,births,deaths,survival,mean_fitness,diversity,energy_balance,height_m,mass_kg,selection_differential,cost_of_transport"];
  const step = Math.max(1, Math.floor(p.history.length / 2000));
  for (let i = 0; i < p.history.length; i += step) {
    const h = p.history[i];
    rows.push([h.gen, h.n, h.births, h.deaths, h.surv.toFixed(3), h.meanFit.toFixed(3),
      h.diversity.toFixed(2), h.energyBal.toFixed(1), h.heightM.toFixed(3), h.massKg.toFixed(2),
      h.selDiff.toFixed(4), h.cot.toFixed(3)].join(","));
  }
  return rows.join("\n");
}

export function exportJSON(p: Population): string {
  return JSON.stringify({
    name: p.name, seed: p.seed, env: p.env, params: p.params,
    generation: p.generation, population: p.N,
    initialGenes: p.initialGenes, finalGenes: meanGenes(p),
    history: p.history.filter((_, i) => i % 10 === 0),
  }, null, 1);
}

export function experimentSummary(p: Population): string {
  const last = p.history[p.history.length - 1];
  const d = derive(last.genes, p.env);
  const lines = [
    `MORPHOGRAV EXPERIMENT SUMMARY`,
    `Population: ${p.name}  •  Seed: ${p.seed}`,
    `Gravity ${p.env.gravity} g • ${p.env.oxygen}% O₂ • ${p.env.pressure} atm • ${p.env.temperature}°C • ${p.env.terrain}`,
    `Generations simulated: ${p.generation.toLocaleString()}`,
    `Final population: ${p.N} (target ${p.params.popSize})`,
    `Avg height ${d.height.toFixed(2)} m • mass ${d.mass.toFixed(1)} kg`,
    `Bone robustness idx ${((p.history.length ? last.genes[T.boneDens] : 50)).toFixed(1)} • muscle idx ${last.genes[T.muscleMass].toFixed(1)}`,
    `Survival ${(last.surv * 100).toFixed(1)}% • diversity ${last.diversity.toFixed(1)}`,
    ``,
    `Interpretation:`,
    ...interpret(p).map((s) => `  - ${s}`),
    ``,
    `Speculative computational model — not a prediction of actual human evolution.`,
  ];
  return lines.join("\n");
}

let baseCache: Derived | null = null;
export function baselineDerived(): Derived {
  if (!baseCache) {
    baseCache = derive(BASELINE_GENES, {
      gravity: 1, pressure: 1, oxygen: 21, temperature: 18, terrain: "plains",
      food: 70, water: 70, dayLength: 24, disasters: false, stability: "stable",
    }, 1.2);
  }
  return baseCache;
}
