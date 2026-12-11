import { useEffect, useMemo, useRef, useState } from "react";
import { SAMPLES, savedFor, replyFor, type Point } from "./model";

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const WORDS = ["Scan.", "Flag.", "Ask.", "Confirm.", "Watch."];
type Line = { phase: number; text: string; kind: "ok" | "bad" | "info" | "warn" };

/** Highlights the quoted spans of a point list inside the text. */
function Marked({ text, points, on, from = 0 }: { text: string; points: Point[]; on: boolean; from?: number }) {
  const spans = points.flatMap((p) => p.spans.filter(([s]) => s >= from).map(([s, e]) => ({ s, e, st: p.status }))).sort((a, b) => a.s - b.s);
  const out: React.ReactNode[] = []; let at = 0;
  spans.forEach((sp, i) => { if (sp.s < at) return; if (sp.s > at) out.push(text.slice(at, sp.s)); out.push(<mark key={i} className={on ? `hit ${sp.st}` : ""}>{text.slice(sp.s, sp.e)}</mark>); at = sp.e; });
  out.push(text.slice(at)); return <>{out}</>;
}

export default function Station() {
  const sample = useMemo(() => (SAMPLES.find((s) => s.name.startsWith("Gym")) ?? SAMPLES[0]).text, []);
  const snap = savedFor(sample), before = snap?.analysis, after = snap?.after, demo = snap?.change_demo;
  const reply = replyFor(sample);
  const box = useRef<HTMLElement>(null);
  const [p, setP] = useState(0);
  const [reduced] = useState(() => !!matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (reduced) { setP(0.99); return; }
    const on = () => { const el = box.current; if (!el) return; const r = el.getBoundingClientRect(); setP(clamp(-r.top / Math.max(1, r.height - innerHeight))); };
    on(); addEventListener("scroll", on, { passive: true }); addEventListener("resize", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); };
  }, [reduced]);

  const lines = useMemo<Line[]>(() => {
    if (!before || !after || !demo) return [];
    const L: Line[] = [{ phase: 0, kind: "info", text: "$ scan gym_request.txt · 10 categories" }];
    before.points.filter((x) => x.status === "confirmed").slice(0, 4).forEach((x) => L.push({ phase: 0, kind: "ok", text: `✓ verified "${x.quotes[0]}" [${x.spans[0][0]}–${x.spans[0][1]}]` }));
    before.points.filter((x) => x.status === "unclear" && x.quotes.length).forEach((x) => L.push({ phase: 1, kind: "bad", text: `! flagged "${x.quotes[0]}" → ${x.title.toLowerCase()} unclear · ${x.risk.toUpperCase()}` }));
    L.push({ phase: 1, kind: "warn", text: `○ ${before.points.filter((x) => x.status === "missing").length} categories never mentioned` });
    if (before.radar?.type) L.push({ phase: 1, kind: "warn", text: `○ radar: ${before.radar.label} · ${before.radar.items.filter((i) => !i.present).length} checks missing` });
    L.push({ phase: 2, kind: "info", text: "→ client link created · private · expires in 7 days" }, { phase: 2, kind: "info", text: "← client answered in their own words" });
    const start = sample.length + 15;
    after.points.filter((x) => x.status === "confirmed" && x.spans.some(([s]) => s >= start)).slice(0, 4).forEach((x) => L.push({ phase: 3, kind: "ok", text: `✓ verified "${x.quotes[0].slice(0, 34)}" → ${x.title.toLowerCase()}` }));
    L.push({ phase: 3, kind: "info", text: `◆ readiness ${before.risk_profile?.readiness_score ?? 22}% → ${after.risk_profile?.readiness_score ?? 64}%` });
    L.push({ phase: 4, kind: "info", text: "$ watch: new client message received" });
    demo.result.changes.forEach((c) => L.push({ phase: 4, kind: "bad", text: `! ${c.title}` }));
    L.push({ phase: 4, kind: "bad", text: `▲ ${demo.result.verdict.toUpperCase()} · re-quote before accepting` });
    return L;
  }, [before, after, demo, sample]);

  if (!before || !after || !demo) return null;
  const phase = Math.min(4, Math.floor(p * 5)), pp = (p * 5) % 1;
  const rows = before.points;
  const b4 = (x: Point) => x.status === "confirmed";
  const afterOk = new Set(after.points.filter((x) => x.status === "confirmed").map((x) => x.category));
  const confirming = rows.filter((x) => !b4(x) && afterOk.has(x.category));
  const doneCount = phase === 3 ? Math.ceil(pp * 1.25 * confirming.length) : phase > 3 ? confirming.length : 0;
  const doneSet = new Set(confirming.slice(0, doneCount).map((x) => x.category));
  const rowState = (x: Point, i: number) => {
    if (phase === 0) return i < Math.ceil(pp * 1.2 * rows.length) ? "scan" : "idle";
    if (b4(x) || doneSet.has(x.category)) return "confirmed";
    return x.status;
  };
  const open = phase === 0 ? null : rows.filter((x, i) => rowState(x, i) !== "confirmed").length;
  const r0 = before.risk_profile?.readiness_score ?? 22, r1 = after.risk_profile?.readiness_score ?? 64;
  const ready = phase < 3 ? r0 : phase === 3 ? Math.round(r0 + (r1 - r0) * clamp(pp * 1.2)) : r1;
  const perPhase = (ph: number) => lines.filter((l) => l.phase === ph);
  const shown = lines.filter((l) => { const same = perPhase(l.phase), k = same.indexOf(l); return p >= l.phase * 0.2 + 0.2 * (k + 0.35) / same.length; });

  return (
    <section ref={box} className={`station ${reduced ? "static" : ""}`} aria-label="Scan, flag, ask, confirm, watch">
      <div className="st-stick">
        <p className="eyebrow">The loop</p>
        <h2 className="st-words">{WORDS.map((w, i) => <span key={w} className={i === phase ? "on" : i < phase ? "past" : ""}>{w} </span>)}</h2>
        <div className="st-grid">
          <div className="st-col st-left">
            <small>Open gaps</small>
            <div className="st-count"><b>{open ?? "–"}</b><span>/ {rows.length}</span></div>
            <ul className="st-rows">{rows.map((x, i) => { const s = rowState(x, i); return <li key={x.id} className={s}><i>{s === "confirmed" ? "✓" : s === "unclear" ? "!" : s === "missing" ? "○" : "·"}</i>{x.title}</li>; })}</ul>
          </div>
          <div className="st-col st-mid">
            <div className="st-card"><small>Client message</small><p><Marked text={sample} points={before.points} on={phase >= 1} /></p></div>
            <div className={`st-card reply ${phase >= 2 ? "in" : ""}`}><small>Client reply · via private link</small><p>{reply}</p></div>
            <div className={`st-card change ${phase >= 4 ? "in" : ""}`}><small>Later message</small><p>{demo.message}</p>
              <div className="st-chips">{demo.result.changes.map((c) => <em key={c.title} className="High">{c.title}</em>)}</div>
              {demo.result.warning && <p className="st-warn">{demo.result.warning}</p>}</div>
          </div>
          <div className="st-col st-right">
            <div className="st-term" aria-label="Crew activity"><small>CREW ACTIVITY</small>
              {shown.map((l, i) => <div key={i} className={`ln ${l.kind}`}>{l.text}</div>)}
            </div>
            <div className="st-ready"><div className="ring" style={{ "--ready": ready } as React.CSSProperties}><b>{ready}%</b></div><div><small>Quote readiness</small><b>{phase >= 4 ? "Re-quote needed" : ready >= 85 ? "Safe to quote" : ready >= 50 ? "Clarify before quoting" : "Do not quote blind"}</b></div></div>
          </div>
        </div>
        <i className="st-bar" style={{ width: `${p * 100}%` }} />
      </div>
    </section>
  );
}
