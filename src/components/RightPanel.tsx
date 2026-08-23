import { useEffect, useState } from "react";
import type { Population, Derived, TraitTrend } from "../sim/engine";
import { TRAITS, GROUPS, BASELINE_GENES, T } from "../sim/traits";
import { Icon, StatRow, TrendDot, MiniBar } from "./ui";

export interface SelSnap {
  popId: string; drawIdx: number; id: number; gen: number; age: number;
  fitness: number; parA: number; parB: number; offspring: number;
  d: Derived; genes: number[];
  lineage: { id: number; gen: number }[][];
}

interface Props {
  pop: Population;
  trends: TraitTrend[];
  derived: Derived;
  sel: SelSnap | null;
  baseline: Derived;
  onOpenAnatomy: () => void;
  onFollowSel: () => void;
  onClearSel: () => void;
  onInspectGene: (idx: number) => void;
}

const TABS = ["Live", "Traits", "Compare", "Individual"] as const;

export default function RightPanel({ pop, trends, derived, sel, baseline, onOpenAnatomy, onFollowSel, onClearSel }: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Live");
  const selId = sel?.id;
  useEffect(() => { if (selId !== undefined) setTab("Individual"); }, [selId]);
  const last = pop.history.length ? pop.history[pop.history.length - 1] : null;
  const prev = pop.history.length > 1 ? pop.history[pop.history.length - 2] : last;

  return (
    <div className="h-full flex flex-col">
      <div className="flex gap-1 mb-2 shrink-0">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`flex-1 py-1.5 rounded font-display text-[10px] font-semibold tracking-widest uppercase transition-all ${
              tab === t ? "bg-amber-glow text-ink-950" : "bg-ink-800 text-ink-300 hover:text-ink-100"}`}>
            {t}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto panel-inset p-2.5">
        {tab === "Live" && last && prev && (
          <div className="rise-in">
            <StatRow label="Population" value={`${pop.N.toLocaleString()} / ~${pop.params.popSize.toLocaleString()}`} color="#53d8e8" />
            <StatRow label="Births (last gen)" value={String(last.births)} color="#9bd356" />
            <StatRow label="Deaths (last gen)" value={String(last.deaths)} color="#ff6b57" />
            <StatRow label="Survival rate" value={(last.surv * 100).toFixed(1) + "%"} />
            <StatRow label="Mean fitness" value={last.meanFit.toFixed(3)} />
            <StatRow label="Energy balance" value={last.energyBal.toFixed(0)} sub="eu/day" color={last.energyBal >= 0 ? "#9bd356" : "#ff6b57"} />
            <StatRow label="Avg height" value={last.heightM.toFixed(3)} sub="m" />
            <StatRow label="Avg mass" value={last.massKg.toFixed(1)} sub="kg" />
            <StatRow label="Cost of transport" value={last.cot.toFixed(2)} sub="eu·kg⁻¹·km⁻¹" />
            <div className="mt-2">
              <div className="flex justify-between items-baseline mb-1">
                <span className="label-tag">Genetic diversity</span>
                <span className="tick-num text-[11px] text-ink-100">{last.diversity.toFixed(1)}</span>
              </div>
              <MiniBar value={last.diversity} max={100} color={last.diversity > 40 ? "#9bd356" : last.diversity > 20 ? "#e8d06b" : "#ff6b57"} />
            </div>

            <div className="mt-3 mb-1 label-tag">Selection pipeline</div>
            <div className="panel p-2 space-y-1">
              <PipelineRow step="1" name="Variation" val={`σ diversity ${last.diversity.toFixed(1)}`} />
              <PipelineRow step="2" name="Heritability" val="quantitative, ~h² 0.6" />
              <PipelineRow step="3" name="Selection" val={`S = ${last.selDiff >= 0 ? "+" : ""}${last.selDiff.toFixed(4)}`} />
              <PipelineRow step="4" name="Reproduction" val={`${last.births} offspring`} />
              <PipelineRow step="5" name="Gen. change" val={`Δh ${(last.heightM - prev.heightM >= 0 ? "+" : "") + ((last.heightM - prev.heightM) * 1000).toFixed(2)} mm`} />
            </div>
            <p className="text-[9px] text-ink-400 mt-1 leading-snug">
              Individuals do not genetically adapt within their lifetime — gene frequencies shift only via differential survival &amp; reproduction between generations.
            </p>

            <div className="mt-3 mb-1 label-tag">Event log</div>
            {pop.eventLog.length === 0 && <p className="text-[10px] text-ink-400">No events recorded.</p>}
            <div className="space-y-0.5 max-h-28 overflow-y-auto">
              {[...pop.eventLog].reverse().slice(0, 12).map((e, i) => (
                <div key={i} className="flex gap-2 text-[10px]">
                  <span className="tick-num text-ink-400 shrink-0">g{e.gen.toLocaleString()}</span>
                  <span className="text-ink-200">{e.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "Traits" && (
          <div className="rise-in">
            {GROUPS.map((gr) => {
              const rows = trends.filter((t) => t.group === gr.id);
              if (!rows.length) return null;
              return (
                <div key={gr.id} className="mb-2.5">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="w-2 h-2 rounded-full" style={{ background: gr.color }} />
                    <span className="label-tag" style={{ color: gr.color }}>{gr.label}</span>
                  </div>
                  {rows.map((t) => (
                    <div key={t.idx} className="flex items-center gap-2 py-[2px] text-[11px] border-b border-ink-800/50 last:border-0">
                      <span className="w-3"><TrendDot dir={t.dir} /></span>
                      <span className="flex-1 text-ink-200">{t.label}</span>
                      <span className="tick-num text-ink-100">{t.mean.toFixed(1)}</span>
                      <span className={`tick-num text-[9px] w-9 text-right ${t.delta > 0.5 ? "text-moss-ok" : t.delta < -0.5 ? "text-coral-warn" : "text-ink-400"}`}>
                        {t.delta > 0.5 ? "+" : ""}{t.delta.toFixed(1)}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })}
            <p className="text-[9px] text-ink-400 leading-snug">
              <span className="text-moss-ok">▲ rising</span> · <span className="text-coral-warn">▼ falling</span> · <span className="text-ink-200">● stable</span> · <span className="text-sand-var">◆ highly variable</span> — vs ~25 generations ago. Gene index 0–100.
            </p>
          </div>
        )}

        {tab === "Compare" && (
          <div className="rise-in">
            <p className="text-[10px] text-ink-300 mb-2 leading-snug">
              Simulated population vs baseline modern-human reference. Normalized indices — not clinical values.
            </p>
            <table className="w-full text-[11px]">
              <thead>
                <tr className="label-tag !text-[8px]">
                  <th className="text-left font-medium pb-1">Trait</th>
                  <th className="text-right font-medium pb-1">Base</th>
                  <th className="text-right font-medium pb-1">Evol</th>
                  <th className="text-right font-medium pb-1">Δ</th>
                </tr>
              </thead>
              <tbody className="tick-num">
                <CmpRow label="Height" base={baseline.height.toFixed(2) + "m"} cur={derived.height.toFixed(2) + "m"} pct={((derived.height / baseline.height) - 1) * 100} />
                <CmpRow label="Body mass" base={baseline.mass.toFixed(0) + "kg"} cur={derived.mass.toFixed(0) + "kg"} pct={((derived.mass / baseline.mass) - 1) * 100} />
                <CmpRow label="Bone robustness" base="100" cur={String(Math.round(((pop.history.length ? pop.history[pop.history.length - 1].genes[T.boneDens] : 50) / BASELINE_GENES[T.boneDens]) * 100))} pct={(((pop.history.length ? pop.history[pop.history.length - 1].genes[T.boneDens] : 50) / BASELINE_GENES[T.boneDens]) - 1) * 100} />
                <CmpRow label="Muscle mass" base="100" cur={String(Math.round(((pop.history.length ? pop.history[pop.history.length - 1].genes[T.muscleMass] : 50) / BASELINE_GENES[T.muscleMass]) * 100))} pct={(((pop.history.length ? pop.history[pop.history.length - 1].genes[T.muscleMass] : 50) / BASELINE_GENES[T.muscleMass]) - 1) * 100} />
                <CmpRow label="Energy efficiency" base="100" cur={String(Math.round((baseline.cot / Math.max(0.1, derived.cot)) * 100))} pct={((baseline.cot / Math.max(0.1, derived.cot)) - 1) * 100} />
                <CmpRow label="Walk speed" base={baseline.walkSpeed.toFixed(2) + "m/s"} cur={derived.walkSpeed.toFixed(2) + "m/s"} pct={((derived.walkSpeed / baseline.walkSpeed) - 1) * 100} />
                <CmpRow label="Jump height" base={baseline.jumpH.toFixed(2) + "m"} cur={derived.jumpH.toFixed(2) + "m"} pct={((derived.jumpH / Math.max(0.01, baseline.jumpH)) - 1) * 100} />
                <CmpRow label="Skeletal load" base={baseline.loadRatio.toFixed(2)} cur={derived.loadRatio.toFixed(2)} pct={((derived.loadRatio / baseline.loadRatio) - 1) * 100} />
              </tbody>
            </table>
            <div className="mt-3 label-tag mb-1">Interpretation (model output)</div>
            <div className="space-y-1.5">
              {interpLines(pop).map((l, i) => (
                <p key={i} className="text-[10px] text-ink-200 leading-snug">{l}</p>
              ))}
            </div>
          </div>
        )}

        {tab === "Individual" && (
          <div className="rise-in">
            {!sel ? (
              <div className="text-center py-8">
                <span className="inline-block text-ink-400 mb-2"><Icon name="target" size={26} /></span>
                <p className="text-[11px] text-ink-300 leading-snug px-2">
                  Click any simulated human in the viewport to inspect its phenotype, fitness, parents and ancestry.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-display text-[13px] font-bold text-amber-glow">Individual #{sel.id}</span>
                  <button onClick={onClearSel} className="text-ink-400 hover:text-ink-100"><Icon name="close" size={12} /></button>
                </div>
                <StatRow label="Generation" value={sel.gen.toLocaleString()} />
                <StatRow label="Age" value={String(sel.age)} sub="gen" />
                <StatRow label="Fitness" value={sel.fitness.toFixed(3)} color="#ffb454" />
                <StatRow label="Height" value={sel.d.height.toFixed(2)} sub="m" />
                <StatRow label="Mass" value={sel.d.mass.toFixed(1)} sub="kg" />
                <StatRow label="Bone robustness" value={sel.genes[T.boneDens].toFixed(0)} sub="/100" />
                <StatRow label="Muscle mass" value={sel.genes[T.muscleMass].toFixed(0)} sub="/100" />
                <StatRow label="Lung efficiency" value={sel.genes[T.lungCap].toFixed(0)} sub="/100" />
                <StatRow label="Energy balance" value={sel.d.balance.toFixed(0)} sub="eu/day" color={sel.d.balance >= 0 ? "#9bd356" : "#ff6b57"} />
                <StatRow label="Walk / run speed" value={`${sel.d.walkSpeed.toFixed(1)} / ${sel.d.runSpeed.toFixed(1)}`} sub="m/s" />
                <StatRow label="Jump height" value={sel.d.jumpH.toFixed(2)} sub="m" />
                <StatRow label="Skeletal load" value={sel.d.loadRatio.toFixed(2)} sub="× capacity" color={sel.d.loadRatio > 0.9 ? "#ff6b57" : "#ecf5f5"} />
                <StatRow label="Parents" value={`#${sel.parA} + #${sel.parB}`} />
                <StatRow label="Offspring" value={String(sel.offspring)} />
                <div className="flex gap-1 mt-2">
                  <button className="btn btn-amber flex-1 !text-[9px]" onClick={onOpenAnatomy}>Anatomy viewer</button>
                  <button className="btn btn-cyan flex-1 !text-[9px]" onClick={onFollowSel}>Follow cam</button>
                </div>
                <div className="mt-3 label-tag mb-1">Ancestry trace</div>
                {sel.lineage.length === 0 && <p className="text-[10px] text-ink-400">Lineage records for deep ancestors have been lost.</p>}
                <div className="space-y-1">
                  {sel.lineage.map((layer, li) => (
                    <div key={li} className="flex items-center gap-1.5">
                      <span className="label-tag w-10 shrink-0">G−{li + 1}</span>
                      <div className="flex flex-wrap gap-1">
                        {layer.map((a) => (
                          <span key={a.id} className="chip !cursor-default !text-[9px]">#{a.id}</span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function PipelineRow({ step, name, val }: { step: string; name: string; val: string }) {
  return (
    <div className="flex items-center gap-2 text-[10px]">
      <span className="font-display font-bold text-amber-glow w-3">{step}</span>
      <span className="text-ink-200 w-20 shrink-0">{name}</span>
      <span className="text-ink-400">→</span>
      <span className="tick-num text-ink-100 truncate">{val}</span>
    </div>
  );
}

function CmpRow({ label, base, cur, pct }: { label: string; base: string; cur: string; pct: number }) {
  return (
    <tr className="border-t border-ink-800/60">
      <td className="py-[3px] text-ink-200 font-body">{label}</td>
      <td className="py-[3px] text-right text-ink-300">{base}</td>
      <td className="py-[3px] text-right text-ink-50">{cur}</td>
      <td className={`py-[3px] text-right ${Math.abs(pct) < 1 ? "text-ink-400" : pct > 0 ? "text-moss-ok" : "text-coral-warn"}`}>
        {pct > 0 ? "+" : ""}{pct.toFixed(0)}%
      </td>
    </tr>
  );
}

function interpLines(pop: Population): string[] {
  const g = pop.env.gravity;
  const lines: string[] = [];
  if (pop.history.length < 2) return ["Run the simulation to generate an interpretation."];
  const first = pop.history[0].genes, last = pop.history[pop.history.length - 1].genes;
  const d = (k: string) => last[T[k]] - first[T[k]];
  if (g > 1.4) {
    lines.push(d("boneDens") > 0 || d("boneThick") > 0
      ? `Skeletal support traits are climbing — carriers of denser/thicker bones survive the ${(g).toFixed(1)}× body-weight load.`
      : `Support traits have not risen yet; variation or time may be limiting the response.`);
    if (d("muscleMass") > 2 || d("muscleStr") > 2) lines.push("Muscle investment is increasing to move and support a heavier effective body.");
  } else if (g < 0.6) {
    if (d("muscleMass") < -2 || d("boneDens") < -2) lines.push("Muscle/bone are trending down where mechanical loading no longer pays for their upkeep.");
    if (d("jump") > 2 || d("balance") > 2) lines.push("Propulsion and stabilization traits are gaining value in low-load locomotion.");
  } else {
    lines.push("Near-ancestral gravity keeps structural traits near baseline; energy and foraging traits dominate the response.");
  }
  if (d("walkEff") > 2) lines.push("Locomotion economy is improving — each km of foraging costs less.");
  if (pop.env.oxygen < 16 && (d("lungCap") > 2 || d("o2Transport") > 2)) lines.push("Oxygen-supply traits are rising to match the thin atmosphere.");
  if (pop.env.temperature < 5 && d("fatStore") + d("heatProd") > 3) lines.push("Cold climate is selecting for insulation and heat production.");
  if (pop.env.temperature > 30 && d("fatStore") + d("heatProd") < -3) lines.push("Heat stress is selecting against insulation and excess metabolic heat.");
  return lines;
}

export function traitLabel(idx: number): string {
  return TRAITS[idx]?.label ?? "";
}
