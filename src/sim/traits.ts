// ─── Trait catalogue, environments, presets & scenarios ────────────────────

export type GroupId =
  | "skeletal" | "muscular" | "cardio" | "respiratory"
  | "metabolic" | "movement" | "proportions";

export interface TraitDef { key: string; label: string; group: GroupId; }

export const TRAITS: TraitDef[] = [
  // Skeletal
  { key: "height", label: "Overall height", group: "skeletal" },
  { key: "legLen", label: "Leg length", group: "skeletal" },
  { key: "armLen", label: "Arm length", group: "skeletal" },
  { key: "torsoLen", label: "Torso length", group: "skeletal" },
  { key: "boneThick", label: "Bone thickness", group: "skeletal" },
  { key: "boneDens", label: "Bone density", group: "skeletal" },
  { key: "jointRob", label: "Joint robustness", group: "skeletal" },
  { key: "spineStr", label: "Spine strength", group: "skeletal" },
  { key: "footSize", label: "Foot size", group: "skeletal" },
  // Muscular
  { key: "muscleMass", label: "Muscle mass", group: "muscular" },
  { key: "muscleStr", label: "Muscle strength", group: "muscular" },
  { key: "muscleEff", label: "Muscle efficiency", group: "muscular" },
  { key: "fatigueRes", label: "Fatigue resistance", group: "muscular" },
  { key: "recovery", label: "Recovery rate", group: "muscular" },
  // Cardiovascular
  { key: "heartStr", label: "Heart strength", group: "cardio" },
  { key: "hrEff", label: "Heart-rate efficiency", group: "cardio" },
  { key: "bloodVol", label: "Blood volume", group: "cardio" },
  { key: "circEff", label: "Circulatory efficiency", group: "cardio" },
  { key: "o2Transport", label: "O₂ transport", group: "cardio" },
  // Respiratory
  { key: "lungCap", label: "Lung capacity", group: "respiratory" },
  { key: "o2Util", label: "O₂ utilization", group: "respiratory" },
  { key: "breathEff", label: "Breathing efficiency", group: "respiratory" },
  // Metabolic
  { key: "basalMet", label: "Basal metabolism", group: "metabolic" },
  { key: "foodEff", label: "Food efficiency", group: "metabolic" },
  { key: "heatProd", label: "Heat production", group: "metabolic" },
  { key: "fatStore", label: "Fat storage", group: "metabolic" },
  { key: "energyRes", label: "Energy reserves", group: "metabolic" },
  // Movement
  { key: "walkEff", label: "Walking efficiency", group: "movement" },
  { key: "runEff", label: "Running efficiency", group: "movement" },
  { key: "jump", label: "Jumping ability", group: "movement" },
  { key: "balance", label: "Balance", group: "movement" },
  { key: "accel", label: "Acceleration", group: "movement" },
  { key: "maxSpeed", label: "Max sustainable speed", group: "movement" },
  // Proportions
  { key: "legRatio", label: "Leg : torso ratio", group: "proportions" },
  { key: "armRatio", label: "Arm : torso ratio", group: "proportions" },
  { key: "shoulderW", label: "Shoulder width", group: "proportions" },
  { key: "hipW", label: "Hip width", group: "proportions" },
  { key: "footRatio", label: "Foot : body ratio", group: "proportions" },
  { key: "headRatio", label: "Head : body ratio", group: "proportions" },
];

export const T: Record<string, number> = Object.fromEntries(
  TRAITS.map((t, i) => [t.key, i])
);
export const TRAIT_COUNT = TRAITS.length;

export const GROUPS: { id: GroupId; label: string; color: string }[] = [
  { id: "skeletal", label: "Skeletal", color: "#e8d06b" },
  { id: "muscular", label: "Muscular", color: "#ff8a7a" },
  { id: "cardio", label: "Cardiovascular", color: "#ff6b57" },
  { id: "respiratory", label: "Respiratory", color: "#53d8e8" },
  { id: "metabolic", label: "Metabolic", color: "#ffb454" },
  { id: "movement", label: "Movement", color: "#9bd356" },
  { id: "proportions", label: "Proportions", color: "#c8dde0" },
];

export type TerrainId =
  | "plains" | "mountains" | "rocky" | "forest"
  | "desert" | "caves" | "highland" | "wetland";

export interface TerrainDef {
  id: TerrainId; label: string; rough: number; climb: number;
  foodMod: number; note: string; ground: string; ground2: string; sky: string;
}

export const TERRAINS: TerrainDef[] = [
  { id: "plains", label: "Flat plains", rough: 0.05, climb: 0.05, foodMod: 1.0, note: "Rewards efficient long-distance travel.", ground: "#3a5230", ground2: "#4a6538", sky: "#7fb4c9" },
  { id: "mountains", label: "Mountains", rough: 0.85, climb: 0.9, foodMod: 0.7, note: "Steep slopes reward climbing strength & grip.", ground: "#5a564e", ground2: "#7a766c", sky: "#8fb6c9" },
  { id: "rocky", label: "Rocky badlands", rough: 0.6, climb: 0.45, foodMod: 0.75, note: "Uneven footing rewards balance & sturdy joints.", ground: "#6b5a4a", ground2: "#84705c", sky: "#a8b4b4" },
  { id: "forest", label: "Forest", rough: 0.35, climb: 0.55, foodMod: 1.15, note: "Dense cover, rich food, agile movement favored.", ground: "#2e4527", ground2: "#3d5a32", sky: "#6fa89b" },
  { id: "desert", label: "Desert", rough: 0.25, climb: 0.15, foodMod: 0.55, note: "Scarce food & water, high heat load.", ground: "#a08552", ground2: "#b89a62", sky: "#c9b48f" },
  { id: "caves", label: "Caverns", rough: 0.5, climb: 0.7, foodMod: 0.65, note: "Dark, cramped; climbing & low light pressure.", ground: "#3a3d42", ground2: "#4c5057", sky: "#232830" },
  { id: "highland", label: "High altitude", rough: 0.55, climb: 0.6, foodMod: 0.7, note: "Thin air rewards O₂ transport & lung capacity.", ground: "#5f6b58", ground2: "#7d8a74", sky: "#7fa8c9" },
  { id: "wetland", label: "Water-rich", rough: 0.3, climb: 0.1, foodMod: 1.2, note: "Soft ground, abundant food, wading favors reach.", ground: "#3f5a45", ground2: "#4f6b52", sky: "#8fc4c9" },
];

export interface Environment {
  gravity: number;      // in g (0.1 – 3.0)
  pressure: number;     // atm
  oxygen: number;       // % of atmosphere
  temperature: number;  // °C
  terrain: TerrainId;
  food: number;         // 0-100
  water: number;        // 0-100
  dayLength: number;    // hours
  disasters: boolean;
  stability: "stable" | "variable" | "extreme";
}

export interface SimParams {
  popSize: number;
  mutationRate: number;      // 0-100 index
  mutationStrength: number;  // 0-100
  startVariation: number;    // 0-100
  reproRate: number;         // 0.5 - 3
  selectionPressure: number; // 1 - 8
  targetGen: number;
  gravityShift?: { atGen: number; to: number } | null;
}

export const DEFAULT_ENV: Environment = {
  gravity: 1.0, pressure: 1.0, oxygen: 21, temperature: 18,
  terrain: "plains", food: 70, water: 70, dayLength: 24,
  disasters: true, stability: "stable",
};

export const DEFAULT_PARAMS: SimParams = {
  popSize: 500, mutationRate: 12, mutationStrength: 35,
  startVariation: 45, reproRate: 1.4, selectionPressure: 3, targetGen: 5000,
};

export const GRAVITY_PRESETS = [
  { label: "Moon", g: 0.16 }, { label: "Mars", g: 0.38 }, { label: "Earth", g: 1.0 },
  { label: "1.5 g", g: 1.5 }, { label: "2 g", g: 2.0 }, { label: "3 g", g: 3.0 },
];

export const POP_COLORS = ["#ffb454", "#53d8e8", "#ff6b57", "#9bd356", "#e8d06b", "#f2a0c0"];
export const POP_NAMES = ["Population A", "Population B", "Population C", "Population D", "Population E", "Population F"];

// Baseline "modern human" reference genome (index scale 0-100)
export const BASELINE_GENES: number[] = TRAITS.map((t) => {
  const map: Record<string, number> = {
    height: 54, legLen: 52, armLen: 50, torsoLen: 52, boneThick: 50, boneDens: 50,
    jointRob: 50, spineStr: 50, footSize: 50, muscleMass: 50, muscleStr: 50,
    muscleEff: 50, fatigueRes: 50, recovery: 50, heartStr: 50, hrEff: 50,
    bloodVol: 50, circEff: 50, o2Transport: 50, lungCap: 50, o2Util: 50,
    breathEff: 50, basalMet: 50, foodEff: 50, heatProd: 50, fatStore: 46,
    energyRes: 50, walkEff: 55, runEff: 50, jump: 45, balance: 50, accel: 50,
    maxSpeed: 50, legRatio: 52, armRatio: 50, shoulderW: 50, hipW: 50,
    footRatio: 50, headRatio: 46,
  };
  return map[t.key] ?? 50;
});

export interface Scenario {
  id: number; name: string; blurb: string;
  env: Partial<Environment>; params: Partial<SimParams>;
}

export const SCENARIOS: Scenario[] = [
  { id: 1, name: "Moon Humans", blurb: "0.16 g — skeletal unloading, bounding locomotion.", env: { gravity: 0.16, pressure: 0.05, oxygen: 40, temperature: -5, terrain: "rocky" }, params: {} },
  { id: 2, name: "Mars Humans", blurb: "0.38 g — cold desert, thin CO₂ air (domed low pressure).", env: { gravity: 0.38, pressure: 0.4, oxygen: 25, temperature: -12, terrain: "desert" }, params: {} },
  { id: 3, name: "Earth Humans", blurb: "1.0 g control run — sanity check against baseline.", env: { gravity: 1.0 }, params: {} },
  { id: 4, name: "Super-Earth", blurb: "2.0 g — heavy loading, premium on strength & support.", env: { gravity: 2.0, terrain: "mountains" }, params: {} },
  { id: 5, name: "Extreme Gravity", blurb: "3.0 g — brutal structural load; energy is everything.", env: { gravity: 3.0, terrain: "rocky", food: 80 }, params: {} },
  { id: 6, name: "Gravity Switch", blurb: "Start at 1 g; at gen 1,500 the planet compresses to 2 g.", env: { gravity: 1.0 }, params: { gravityShift: { atGen: 1500, to: 2.0 } } },
  { id: 7, name: "Split Evolution", blurb: "One founder population forked across six gravities.", env: {}, params: {}, },
  { id: 8, name: "Resource Scarcity", blurb: "Low gravity + famine — efficiency over structure.", env: { gravity: 0.5, food: 25, water: 35, terrain: "desert" }, params: {} },
  { id: 9, name: "High-g Feast", blurb: "2.0 g with abundant food — does surplus change the path?", env: { gravity: 2.0, food: 95, water: 90 }, params: {} },
  { id: 10, name: "Random Planet", blurb: "Procedurally generated world, 100,000 generations.", env: {}, params: { targetGen: 100000 } },
];

export function randomEnvironment(rng: () => number): Environment {
  const terrain = TERRAINS[Math.floor(rng() * TERRAINS.length)].id;
  return {
    gravity: Math.round((0.1 + rng() * 2.9) * 100) / 100,
    pressure: Math.round((0.2 + rng() * 1.8) * 100) / 100,
    oxygen: Math.round(8 + rng() * 27),
    temperature: Math.round(-30 + rng() * 70),
    terrain,
    food: Math.round(25 + rng() * 70),
    water: Math.round(25 + rng() * 70),
    dayLength: Math.round(10 + rng() * 30),
    disasters: true,
    stability: rng() < 0.5 ? "variable" : "stable",
  };
}
