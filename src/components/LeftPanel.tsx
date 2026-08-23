import type { Environment, SimParams, Scenario } from "../sim/traits";
import { GRAVITY_PRESETS, TERRAINS, SCENARIOS } from "../sim/traits";
import { Icon, Section, Seg, Slider } from "./ui";

interface Props {
  env: Environment;
  params: SimParams;
  popName: string;
  onEnv: (p: Partial<Environment>) => void;
  onParams: (p: Partial<SimParams>) => void;
  onScenario: (s: Scenario) => void;
  onRandomPlanet: () => void;
}

export default function LeftPanel({ env, params, popName, onEnv, onParams, onScenario, onRandomPlanet }: Props) {
  const extreme = params.mutationRate > 45 || params.selectionPressure > 6;
  return (
    <div className="h-full overflow-y-auto pr-1 space-y-0">
      <Section title="Gravity & Environment" icon="globe" accent="#ffb454">
        <div className="label-tag mb-1">Gravity presets</div>
        <div className="flex flex-wrap gap-1 mb-2">
          {GRAVITY_PRESETS.map((g) => (
            <button key={g.label} className={`chip ${Math.abs(env.gravity - g.g) < 0.02 ? "chip-on" : ""}`}
              onClick={() => onEnv({ gravity: g.g })}>
              {g.label}
            </button>
          ))}
          <span className="chip !cursor-default text-ink-300">custom</span>
        </div>
        <Slider label="Gravity" value={env.gravity} min={0.1} max={3} step={0.01} unit=" g"
          onChange={(v) => onEnv({ gravity: Math.round(v * 100) / 100 })} />
        <div className="grid grid-cols-2 gap-x-3">
          <Slider label="Atm. pressure" value={env.pressure} min={0.1} max={2.5} step={0.05} unit=" atm"
            onChange={(v) => onEnv({ pressure: v })} />
          <Slider label="Oxygen" value={env.oxygen} min={5} max={40} step={1} unit="%"
            onChange={(v) => onEnv({ oxygen: v })} />
          <Slider label="Temperature" value={env.temperature} min={-40} max={50} step={1} unit="°C"
            onChange={(v) => onEnv({ temperature: v })} />
          <Slider label="Day length" value={env.dayLength} min={6} max={60} step={1} unit="h"
            onChange={(v) => onEnv({ dayLength: v })} />
        </div>
        <div className="label-tag mb-1 mt-1">Terrain</div>
        <select className="w-full mb-1" value={env.terrain}
          onChange={(e) => onEnv({ terrain: e.target.value as Environment["terrain"] })}>
          {TERRAINS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <p className="text-[10px] text-ink-300 mb-2 leading-snug">
          {TERRAINS.find((t) => t.id === env.terrain)?.note}
        </p>
        <div className="label-tag mb-1">Environmental stability</div>
        <Seg options={[{ v: "stable", label: "Stable" }, { v: "variable", label: "Variable" }, { v: "extreme", label: "Extreme" }]}
          value={env.stability} onChange={(v) => onEnv({ stability: v as Environment["stability"] })} />
        <label className="flex items-center gap-2 mt-2 text-[11px] text-ink-200 cursor-pointer select-none">
          <input type="checkbox" checked={env.disasters} onChange={(e) => onEnv({ disasters: e.target.checked })} />
          Random disasters enabled
        </label>
      </Section>

      <Section title="Population & Reproduction" icon="users" accent="#9bd356" defaultOpen={false}>
        <div className="label-tag mb-1">Target population — {popName}</div>
        <Seg options={[100, 500, 1000, 2500, 5000].map((n) => ({ v: n, label: n >= 1000 ? n / 1000 + "k" : String(n) }))}
          value={params.popSize} onChange={(v) => onParams({ popSize: v })} />
        <div className="mt-2">
          <Slider label="Reproduction rate" value={Math.round(params.reproRate * 100)} min={50} max={300} step={5} unit="%"
            onChange={(v) => onParams({ reproRate: v / 100 })} />
          <Slider label="Experiment length" value={params.targetGen} min={500} max={100000} step={500} unit=" gen"
            onChange={(v) => onParams({ targetGen: v })} />
        </div>
      </Section>

      <Section title="Genetics & Mutation Lab" icon="dna" accent="#53d8e8">
        <Slider label="Mutation rate" value={params.mutationRate} min={0} max={100} step={1} unit=" idx"
          onChange={(v) => onParams({ mutationRate: v })} cyan />
        <Slider label="Mutation strength" value={params.mutationStrength} min={1} max={100} step={1}
          onChange={(v) => onParams({ mutationStrength: v })} cyan />
        <Slider label="Starting variation" value={params.startVariation} min={0} max={100} step={1}
          onChange={(v) => onParams({ startVariation: v })} cyan />
        <Slider label="Selection pressure" value={params.selectionPressure} min={1} max={8} step={0.5} unit="×"
          onChange={(v) => onParams({ selectionPressure: v })} cyan warn={params.selectionPressure > 6} />
        {extreme && (
          <div className="mt-1 mb-1 flex gap-2 items-start p-2 rounded border border-coral-warn/40 bg-coral-warn/10">
            <span className="text-coral-warn mt-0.5"><Icon name="alert" size={13} /></span>
            <p className="text-[10px] text-coral-warn/90 leading-snug">
              Artificial experimental conditions. Extreme mutation/selection rates exceed anything seen in nature and produce speculative outliers.
            </p>
          </div>
        )}
        <p className="text-[10px] text-ink-300 leading-snug">
          Diploid-style inheritance: each offspring recombines one allele per locus from two tournament-selected parents; small-effect mutations are common, large-effect ones rare. Drift, founder effects and bottlenecks emerge from finite population size.
        </p>
      </Section>

      <Section title="Resources" icon="flask" accent="#e8d06b" defaultOpen={false}>
        <Slider label="Food availability" value={env.food} min={5} max={100} step={1} unit="%"
          onChange={(v) => onEnv({ food: v })} />
        <Slider label="Water availability" value={env.water} min={5} max={100} step={1} unit="%"
          onChange={(v) => onEnv({ water: v })} />
        <p className="text-[10px] text-ink-300 leading-snug">
          Scarcer resources force longer foraging distances — movement efficiency becomes worth more. Density-dependent competition regulates population near carrying capacity.
        </p>
      </Section>

      <Section title="Preset Experiments" icon="tree" accent="#ff6b57" defaultOpen={false}>
        <div className="space-y-1">
          {SCENARIOS.map((s) => (
            <button key={s.id} onClick={() => onScenario(s)}
              className="w-full text-left p-2 rounded border border-ink-700 bg-ink-850 hover:border-ink-400 hover:bg-ink-800 transition-all group">
              <div className="flex items-center gap-2">
                <span className="tick-num text-[10px] text-ink-400 group-hover:text-amber-glow">#{String(s.id).padStart(2, "0")}</span>
                <span className="font-display text-[11px] font-semibold tracking-wide text-ink-100 uppercase">{s.name}</span>
              </div>
              <div className="text-[10px] text-ink-300 leading-snug mt-0.5">{s.blurb}</div>
            </button>
          ))}
          <button onClick={onRandomPlanet} className="btn w-full !text-[10px] mt-1">
            ⚄ Generate random planet
          </button>
        </div>
      </Section>
    </div>
  );
}
