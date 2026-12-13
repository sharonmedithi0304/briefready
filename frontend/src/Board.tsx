import { useEffect, useRef, useState } from "react";
import { byCategory, Point, readinessOf, resolved, Result, Rubric, rubric } from "./model";

const FALLBACK_SCORE = { High: 8, Medium: 6, Low: 3 };
const colour = { High: "var(--gap)", Medium: "var(--warn)", Low: "var(--ok)" };

/** Counts up to a value; jumps straight there when motion is reduced. */
function useCount(target: number) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(target); return; }
    const start = performance.now(), a = from.current;
    let raf = 0;
    const tick = (t: number) => { const k = Math.min(1, (t - start) / 700); setV(Math.round(a + (target - a) * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(tick); else from.current = target; };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}
const Num = ({ n }: { n: number }) => <>{useCount(n)}</>;

function Gauge({ value, label, tone, id }: { value: number; label: string; tone: string; id: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="gauge" data-explain={`gauge:${id}`}>
      <svg viewBox="0 0 120 70" role="img" aria-label={`${label} ${v}%`}>
        <path d="M10 62 A50 50 0 0 1 110 62" pathLength={100} className="g-track" />
        <path d="M10 62 A50 50 0 0 1 110 62" pathLength={100} className="g-fill" style={{ stroke: tone, strokeDasharray: `${v} 100` }} />
      </svg>
      <b><Num n={v} />%</b><small>{label}</small>
    </div>
  );
}

export default function Board({ result, points }: { result: Result; points: Point[] }) {
  const [rub, setRub] = useState<Rubric | null>(null);
  useEffect(() => { rubric().then(setRub).catch(() => setRub(null)); }, []);
  const all = byCategory(points);
  const open = all.filter((p) => !resolved(p));
  const profile = result.risk_profile;
  const ready = readinessOf(all, profile);
  const risk = profile?.total_risk_score ?? Math.min(100, Math.round(open.reduce((s, p) => s + (p.risk_score ?? FALLBACK_SCORE[p.risk]), 0) / Math.max(1, all.length * 9) * 100));
  const n = (r: string) => open.filter((p) => p.risk === r).length;
  const states = (["confirmed", "unclear", "missing"] as const).map((s) => ({ s, n: all.filter((p) => (resolved(p) ? "confirmed" : p.status) === s).length }));
  const total = Math.max(1, states.reduce((a, b) => a + b.n, 0));
  const hue = { confirmed: "var(--ok)", unclear: "var(--gap)", missing: "var(--warn)" };
  let offset = 0;

  return (
    <div className="board">
      <header><h1>Risk <span>board</span></h1><p className="quote-line">Built live from the verified analysis. Answer a question and watch the risk leave the board.</p></header>

      <div className="kpis">
        {[["High", n("High")], ["Medium", n("Medium")], ["Low", n("Low")]].map(([r, v]) =>
          <div key={r} data-explain={`kpi:${r}`} className={`kpi ${r}`}><b><Num n={v as number} /></b><span>{r} risk open</span><u style={{ width: `${Math.min(100, (v as number) * 14)}%` }} /></div>)}
        <div className="kpi Settled" data-explain="kpi:Settled"><b><Num n={all.length - open.length} /></b><span>Settled</span><u style={{ width: `${(100 * (all.length - open.length)) / Math.max(1, all.length)}%` }} /></div>
      </div>

      <div className="board-grid">
        <section className="panel" data-explain="matrix">
          <h3>Risk matrix</h3>
          <div className="matrix-wrap"><div className="y-axis"><small>High scope</small><small>Medium</small><small>Low</small></div>
          <div className="matrix" role="img" aria-label="Open categories by scope impact and pricing dependency">
            {[3, 2, 1].map((sc) => [1, 2, 3].map((pr) => {
              const here = open.filter((p) => { const s = rub?.categories.find((c) => c.id === p.category)?.default_scores; return s && s.scope === sc && s.pricing === pr; });
              const heat = sc + pr;
              return <div key={`${sc}${pr}`} className={`cell h${heat}`}>{here.map((p) => <span key={p.id} title={`${p.title}: ${p.risk}`} className={p.risk}>{p.title}</span>)}</div>;
            }))}
          </div></div>
          <div className="axes"><small>← low pricing dependency</small><small>high pricing dependency →</small></div>
          <small className="hint">Vertical: scope impact (top = biggest). {rub ? "Scores come from the public /api/rubric." : "Loading rubric…"}</small>
        </section>

        <section className="panel">
          <h3>Readiness and risk</h3>
          <div className="gauges"><Gauge value={ready} id="ready" label="Quote readiness" tone="var(--ok)" /><Gauge value={risk} id="risk" label="Risk index" tone="var(--gap)" /></div>
          <h3 className="sub">Decision status</h3>
          <div className="donut-row" data-explain="donut">
            <svg viewBox="0 0 42 42" className="donut" role="img" aria-label="Confirmed, unclear and missing split">
              <circle cx="21" cy="21" r="15.9" className="d-track" />
              {states.map(({ s, n }) => { const len = (100 * n) / total; const el = <circle key={s} cx="21" cy="21" r="15.9" pathLength={100} className="d-seg" style={{ stroke: hue[s], strokeDasharray: `${len} ${100 - len}`, strokeDashoffset: -offset }} />; offset += len; return el; })}
            </svg>
            <ul>{states.map(({ s, n }) => <li key={s}><i style={{ background: hue[s] }} />{n} {s}</li>)}</ul>
          </div>
        </section>

        {(profile?.top_blockers?.length ?? 0) > 0 && (
          <section className="panel wide" data-explain="blockers">
            <h3>Top blockers to clear first</h3>
            <ol className="blockers">{profile!.top_blockers.slice(0, 4).map((t, i) => (
              <li key={t.id}><i>{i + 1}</i><div><b>{t.title}</b><span>{t.question ?? "Needs a decision before quoting."}</span></div><em className={t.risk}>{t.risk}</em></li>))}
            </ol>
          </section>)}

        <section className="panel wide" data-explain="bars">
          <h3>Risk by category</h3>
          {all.length === 0 ? <p>Nothing analysed.</p> : [...all].sort((a, b) => Number(resolved(a)) - Number(resolved(b)) || (b.risk_score ?? FALLBACK_SCORE[b.risk]) - (a.risk_score ?? FALLBACK_SCORE[a.risk])).map((p) => {
            const score = resolved(p) ? 0 : p.risk_score ?? FALLBACK_SCORE[p.risk];
            return (
              <div key={p.id} className="bar-row" data-explain={`bar:${p.id}`}>
                <span>{p.title}</span>
                <div className="bar"><i style={{ width: `${resolved(p) ? 6 : (score / 9) * 100}%`, background: resolved(p) ? "var(--ok)" : colour[p.risk] }} /></div>
                <small>{resolved(p) ? "settled" : `${p.risk} · ${score}/9`}</small>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
