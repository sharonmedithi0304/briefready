import { useEffect, useState } from "react";
import { Point, readinessOf, resolved, Result, Rubric, rubric } from "./model";

const FALLBACK_SCORE = { High: 8, Medium: 6, Low: 3 };
const colour = { High: "var(--gap)", Medium: "var(--warn)", Low: "var(--ok)" };

function Gauge({ value, label, tone }: { value: number; label: string; tone: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="gauge">
      <svg viewBox="0 0 120 70" role="img" aria-label={`${label} ${v}%`}>
        <path d="M10 62 A50 50 0 0 1 110 62" pathLength={100} className="g-track" />
        <path d="M10 62 A50 50 0 0 1 110 62" pathLength={100} className="g-fill" style={{ stroke: tone, strokeDasharray: `${v} 100` }} />
      </svg>
      <b>{v}%</b><small>{label}</small>
    </div>
  );
}

export default function Board({ result, points }: { result: Result; points: Point[] }) {
  const [rub, setRub] = useState<Rubric | null>(null);
  useEffect(() => { rubric().then(setRub).catch(() => setRub(null)); }, []);
  const open = points.filter((p) => !resolved(p));
  const profile = result.risk_profile;
  const ready = readinessOf(points, profile);
  const risk = profile?.total_risk_score ?? Math.min(100, Math.round(open.reduce((s, p) => s + (p.risk_score ?? FALLBACK_SCORE[p.risk]), 0) / Math.max(1, points.length * 9) * 100));
  const n = (r: string) => open.filter((p) => p.risk === r).length;
  const states = (["confirmed", "unclear", "missing"] as const).map((s) => ({ s, n: points.filter((p) => (resolved(p) ? "confirmed" : p.status) === s).length }));
  const total = Math.max(1, states.reduce((a, b) => a + b.n, 0));
  const hue = { confirmed: "var(--ok)", unclear: "var(--warn)", missing: "var(--gap)" };
  let offset = 0;

  return (
    <div className="board">
      <header><h1>Risk <span>board</span></h1><p className="quote-line">Built live from the verified analysis. Answer a question and watch the risk leave the board.</p></header>

      <div className="kpis">
        {[["High", n("High")], ["Medium", n("Medium")], ["Low", n("Low")]].map(([r, v]) =>
          <div key={r} className={`kpi ${r}`}><b>{v}</b><span>{r} risk open</span></div>)}
        <div className="kpi Settled"><b>{points.length - open.length}</b><span>Settled</span></div>
      </div>

      <div className="board-grid">
        <section className="panel">
          <h3>Risk matrix</h3>
          <div className="matrix" role="img" aria-label="Open categories by scope impact and pricing dependency">
            {[3, 2, 1].map((sc) => [1, 2, 3].map((pr) => {
              const here = open.filter((p) => { const s = rub?.categories.find((c) => c.id === p.category)?.default_scores; return s && s.scope === sc && s.pricing === pr; });
              const heat = sc + pr;
              return <div key={`${sc}${pr}`} className={`cell h${heat}`}>{here.map((p) => <span key={p.id} title={p.title}>{p.title}</span>)}</div>;
            }))}
          </div>
          <div className="axes"><small>← low pricing dependency</small><small>high pricing dependency →</small></div>
          <small className="hint">Vertical: scope impact (top = biggest). {rub ? "Scores come from the public /api/rubric." : "Loading rubric…"}</small>
        </section>

        <section className="panel">
          <h3>Readiness and risk</h3>
          <div className="gauges"><Gauge value={ready} label="Quote readiness" tone="var(--ok)" /><Gauge value={risk} label="Risk index" tone="var(--gap)" /></div>
          <h3 className="sub">Decision status</h3>
          <div className="donut-row">
            <svg viewBox="0 0 42 42" className="donut" role="img" aria-label="Confirmed, unclear and missing split">
              <circle cx="21" cy="21" r="15.9" className="d-track" />
              {states.map(({ s, n }) => { const len = (100 * n) / total; const el = <circle key={s} cx="21" cy="21" r="15.9" pathLength={100} className="d-seg" style={{ stroke: hue[s], strokeDasharray: `${len} ${100 - len}`, strokeDashoffset: -offset }} />; offset += len; return el; })}
            </svg>
            <ul>{states.map(({ s, n }) => <li key={s}><i style={{ background: hue[s] }} />{n} {s}</li>)}</ul>
          </div>
        </section>

        <section className="panel wide">
          <h3>Risk by category</h3>
          {points.length === 0 ? <p>Nothing analysed.</p> : [...points].sort((a, b) => Number(resolved(a)) - Number(resolved(b)) || (b.risk_score ?? FALLBACK_SCORE[b.risk]) - (a.risk_score ?? FALLBACK_SCORE[a.risk])).map((p) => {
            const score = resolved(p) ? 0 : p.risk_score ?? FALLBACK_SCORE[p.risk];
            return (
              <div key={p.id} className="bar-row">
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
