import type { ReactNode } from "react";

// ── Inline SVG icon set ─────────────────────────────────────────────────────
export function Icon({ name, size = 14, className = "" }: { name: string; size?: number; className?: string }) {
  const p: Record<string, ReactNode> = {
    play: <path d="M5 3l12 9-12 9V3z" fill="currentColor" stroke="none" />,
    pause: <><rect x="5" y="4" width="4.5" height="16" fill="currentColor" stroke="none" /><rect x="14.5" y="4" width="4.5" height="16" fill="currentColor" stroke="none" /></>,
    step: <><path d="M4 4l9 8-9 8V4z" fill="currentColor" stroke="none" /><rect x="16" y="4" width="3" height="16" fill="currentColor" stroke="none" /></>,
    ff: <path d="M3 4l8 8-8 8V4zm10 0l8 8-8 8V4z" fill="currentColor" stroke="none" />,
    reset: <path d="M4 10a8 8 0 1 1 2.3 6.3M4 10V4m0 6h6" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
    dna: <path d="M6 2c0 5 12 5 12 10s-12 5-12 10M18 2c0 5-12 5-12 10s12 5 12 10M7.5 6h9M7.5 18h9M9 12h6" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />,
    globe: <><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" fill="none" /><path d="M3 12h18M12 3c3 3.5 3 14 0 18M12 3c-3 3.5-3 14 0 18" stroke="currentColor" strokeWidth="1.5" fill="none" /></>,
    flask: <path d="M9 3h6M10 3v5L4.5 19a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 8V3M7.5 15h9" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
    chart: <path d="M4 20V6M4 20h16M8 16v-5m4 5V8m4 8v-3m4 3V5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />,
    bone: <path d="M8 8l8 8M6.5 9.5a2.5 2.5 0 1 1-2-4.4 2.5 2.5 0 1 1 4.4 2zm11 5a2.5 2.5 0 1 1 2 4.4 2.5 2.5 0 1 1-4.4-2z" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />,
    users: <><circle cx="9" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.8" fill="none" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.5a3 3 0 0 1 0 5.8M17.5 14.5c2.1.7 3.5 2.7 3.5 5.5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" /></>,
    save: <path d="M5 3h11l5 5v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 3v5h7V3M8 21v-7h8v7" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinejoin="round" />,
    book: <path d="M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2V5zm0 14a2 2 0 0 1 2-2h14M9 7h7" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinejoin="round" />,
    tree: <path d="M12 21v-5m0 0l-4-4m4 4l4-4M7 12a4 4 0 1 1 1-7.9A4.5 4.5 0 0 1 16.5 5 4 4 0 0 1 17 12l-5 0z" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
    cam: <><rect x="3" y="7" width="18" height="13" rx="2" stroke="currentColor" strokeWidth="1.8" fill="none" /><path d="M8 7l1.5-3h5L16 7" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinejoin="round" /><circle cx="12" cy="13.5" r="3.5" stroke="currentColor" strokeWidth="1.8" fill="none" /></>,
    target: <><circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.8" fill="none" /><circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" fill="none" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></>,
    alert: <path d="M12 3L1.8 20.2h20.4L12 3zm0 7v5m0 3v.5" stroke="currentColor" strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
    close: <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />,
    film: <><rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.8" fill="none" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" stroke="currentColor" strokeWidth="1.5" /></>,
    download: <path d="M12 3v11m0 0l-4.5-4.5M12 14l4.5-4.5M4 18v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
    split: <path d="M12 3v5m0 0c0 4-6 4-6 9v4m6-13c0 4 6 4 6 9v4" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />,
    arrowUp: <path d="M12 19V5m0 0l-6 6m6-6l6 6" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      {p[name] ?? null}
    </svg>
  );
}

export function TrendDot({ dir }: { dir: "up" | "down" | "stable" | "variable" }) {
  const map = {
    up: ["#9bd356", "▲"], down: ["#ff6b57", "▼"],
    stable: ["#93b6bc", "●"], variable: ["#e8d06b", "◆"],
  } as const;
  const [c, s] = map[dir];
  return <span className="text-[9px] leading-none" style={{ color: c }} title={`${dir}`}>{s}</span>;
}

export function Slider(props: {
  label: string; value: number; min: number; max: number; step?: number;
  unit?: string; onChange: (v: number) => void; cyan?: boolean; warn?: boolean;
}) {
  return (
    <div className="mb-2.5">
      <div className="flex items-baseline justify-between mb-1">
        <span className="label-tag">{props.label}</span>
        <span className={`tick-num text-[11px] ${props.warn ? "text-coral-warn" : "text-ink-100"}`}>
          {props.value}{props.unit ?? ""}
        </span>
      </div>
      <input
        type="range" min={props.min} max={props.max} step={props.step ?? 1}
        value={props.value} className={props.cyan ? "cyan" : ""}
        onChange={(e) => props.onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}

export function Seg<T extends string | number>(props: {
  options: { v: T; label: string }[]; value: T; onChange: (v: T) => void; small?: boolean;
}) {
  return (
    <div className="flex gap-1 flex-wrap">
      {props.options.map((o) => (
        <button key={String(o.v)} onClick={() => props.onChange(o.v)}
          className={`chip ${props.value === o.v ? "chip-on" : ""} ${props.small ? "!text-[9px] !px-2" : ""}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Section(props: { title: string; icon: string; children: ReactNode; defaultOpen?: boolean; accent?: string }) {
  return (
    <details open={props.defaultOpen ?? true} className="panel mb-2 overflow-hidden">
      <summary className="flex items-center gap-2 px-3 py-2 hover:bg-ink-800 transition-colors select-none">
        <span className="chev text-ink-300 text-[10px]">▶</span>
        <span style={{ color: props.accent ?? "#53d8e8" }}><Icon name={props.icon} size={13} /></span>
        <span className="label-tag !text-[10px] !text-ink-100 flex-1">{props.title}</span>
      </summary>
      <div className="px-3 pb-3 pt-1">{props.children}</div>
    </details>
  );
}

export function StatRow(props: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="flex items-baseline justify-between py-[3px] border-b border-ink-800/60 last:border-0">
      <span className="text-[11px] text-ink-200">{props.label}</span>
      <span className="tick-num text-[12px] font-medium" style={{ color: props.color ?? "#ecf5f5" }}>
        {props.value}{props.sub && <span className="text-[9px] text-ink-300 ml-1">{props.sub}</span>}
      </span>
    </div>
  );
}

export function MiniBar(props: { value: number; max: number; color: string; h?: number }) {
  const pct = Math.max(0, Math.min(100, (props.value / Math.max(0.001, props.max)) * 100));
  return (
    <div className="w-full rounded-sm overflow-hidden" style={{ height: props.h ?? 5, background: "#102024" }}>
      <div className="h-full rounded-sm transition-all duration-300" style={{ width: pct + "%", background: props.color }} />
    </div>
  );
}

export function download(name: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 800);
}
