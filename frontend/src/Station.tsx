import { useEffect, useMemo, useRef, useState } from "react";
import { SAMPLES, savedFor, replyFor, type Point } from "./model";

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
/** Where the rail robot stands, in node units (0 = Scan ... 4 = Watch). It stays on a step's node while that step's work runs,
 *  then travels to the next node during the last 20% of the step, so it arrives exactly as the next step begins. */
const TRAVEL = 0.2;
const botTarget = (p: number) => { const ph = Math.min(4, Math.floor(p * 5)), pp = p * 5 - ph; return ph >= 4 ? 4 : ph + ease((pp - (1 - TRAVEL)) / TRAVEL); };
const WORDS = ["Scan", "Flag", "Ask", "Confirm", "Watch"];
const BLURB = ["The lens reads every word of the client message.", "Unclear and never-mentioned items get marked.", "A private link asks the client only what is missing.", "Replies are verified word for word and readiness climbs.", "A later message is checked for deadline, page and scope creep."];
type Line = { phase: number; text: string; kind: "ok" | "bad" | "info" | "warn" };

/** Highlights the quoted spans of a point list inside the text. */
function RailBot() {
  return (
    <svg viewBox="0 0 110 84" width="100%" height="100%" aria-hidden="true">
      <g className="rb-body">
        <line x1="55" y1="6" x2="55" y2="17" stroke="#9aa4b8" strokeWidth="2.2" /><circle className="rb-tip" cx="55" cy="5" r="3.2" fill="#43e6a0" />
        <rect x="36" y="16" width="38" height="20" rx="8" fill="#23455a" stroke="#4d7f9c" strokeWidth="1.5" />
        <circle cx="47" cy="26" r="6.6" fill="#04060a" /><circle cx="63" cy="26" r="6.6" fill="#04060a" />
        <circle className="rb-eye" cx="47" cy="26" r="4.4" fill="#43e6a0" /><circle className="rb-eye" cx="63" cy="26" r="4.4" fill="#43e6a0" />
        <rect x="34" y="38" width="42" height="24" rx="8" fill="#2c5570" stroke="#4d7f9c" strokeWidth="1.5" />
        <rect x="42" y="45" width="26" height="9" rx="2.5" fill="#06090f" /><rect x="45" y="47.5" width="3" height="4" fill="#ffc24b" /><rect x="50" y="47" width="16" height="5" fill="#43e6a0" opacity=".85" />
        <g className="rb-arm"><path d="M76 46 L90 50 L99 47" stroke="#9aa4b8" strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /><circle cx="76" cy="46" r="4" fill="#9aa4b8" />
          <g className="rb-claw"><path d="M99 47 L108 42" stroke="#cfd5e4" strokeWidth="3" strokeLinecap="round" /><path className="rb-c2" d="M99 47 L108 53" stroke="#cfd5e4" strokeWidth="3" strokeLinecap="round" /></g></g>
        <path d="M34 50 L24 58" stroke="#9aa4b8" strokeWidth="4.5" strokeLinecap="round" /><circle cx="22" cy="60" r="3.5" fill="#cfd5e4" />
      </g>
      <rect x="22" y="62" width="66" height="16" rx="8" fill="#10131b" stroke="#2f3646" strokeWidth="1.5" />
      <g stroke="#2f3646" strokeWidth="2">{[30, 38, 46, 54, 62, 70, 78].map((x) => <line key={x} x1={x} y1="64" x2={x} y2="76" />)}</g>
      {[34, 55, 76].map((x) => <circle key={x} cx={x} cy="70" r="3.4" fill="#23455a" stroke="#43e6a0" strokeWidth="1.2" />)}
    </svg>
  );
}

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
  const botEl = useRef<HTMLDivElement>(null), beamEl = useRef<HTMLElement>(null), botGoal = useRef(0);
  botGoal.current = botTarget(p);
  const goto = (i: number) => {
    const el = box.current; if (!el) return;
    if (reduced) { setP(i * 0.2 + 0.1); return; }
    const y = el.getBoundingClientRect().top + scrollY + (el.offsetHeight - innerHeight) * (i * 0.2 + 0.1);
    const root = document.documentElement, prev = root.style.scrollBehavior; root.style.scrollBehavior = "auto"; scrollTo({ top: y, behavior: "auto" }); root.style.scrollBehavior = prev;
  };
  const [reduced] = useState(() => !!matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (reduced) { setP(0.99); return; }
    const on = () => { const el = box.current; if (!el) return; const r = el.getBoundingClientRect(); setP(clamp(-r.top / Math.max(1, r.height - innerHeight))); };
    on(); addEventListener("scroll", on, { passive: true }); addEventListener("resize", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); };
  }, [reduced]);

  // The robot follows its target with a critically damped spring: no snapping, no overshoot, same feel at any refresh rate.
  useEffect(() => {
    const place = (pos: number, vel: number) => {
      if (botEl.current) { botEl.current.style.left = `${10 + 20 * pos}%`; botEl.current.style.transform = `translateX(-50%) rotate(${clamp(vel * 2.2, -6, 6)}deg)`; }
      if (beamEl.current) beamEl.current.style.width = `${20 * pos}%`;
    };
    if (reduced) { place(botGoal.current, 0); return; }
    let pos = botGoal.current, vel = 0, last = performance.now(), raf = 0; const w = 8; place(pos, 0);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const goal = botGoal.current; if (Math.abs(goal - pos) < 0.0004 && Math.abs(vel) < 0.0004) { if (pos !== goal) { pos = goal; vel = 0; place(pos, 0); } return; }
      vel += (w * w * (goal - pos) - 2 * w * vel) * dt; pos += vel * dt; place(pos, vel);
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [reduced]);

  const lines = useMemo<Line[]>(() => {
    if (!before || !after || !demo) return [];
    const L: Line[] = [{ phase: 0, kind: "info", text: "$ scan gym_request.txt · 10 categories" }];
    before.points.filter((x) => x.status === "confirmed").slice(0, 4).forEach((x) => L.push({ phase: 0, kind: "ok", text: `✓ verified "${x.quotes[0]}" [${x.spans[0][0]}–${x.spans[0][1]}]` }));
    before.points.filter((x) => x.status === "unclear" && x.quotes.length).forEach((x) => L.push({ phase: 1, kind: "bad", text: `! flagged "${x.quotes[0]}" → ${x.title.toLowerCase()} unclear · ${x.risk.toUpperCase()}` }));
    L.push({ phase: 1, kind: "warn", text: `○ ${before.points.filter((x) => x.status === "missing").length} categories never mentioned` });
    if (before.radar?.type) L.push({ phase: 1, kind: "warn", text: `○ radar: ${before.radar.label} · ${before.radar.items.filter((i) => !i.present).length} checks missing` });
    L.push({ phase: 2, kind: "info", text: "→ client link created · private · expires in 7 days" }, { phase: 2, kind: "info", text: "… private link sent · awaiting the client's reply" }, { phase: 3, kind: "info", text: "← client answered in their own words" });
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
  const isChg = (x: Point) => phase >= 4 && demo.result.changes.some((c) => { const t = c.title.toLowerCase(); return t.includes(x.category.toLowerCase().slice(0, 5)) || (x.category === "scope" && t.includes("pages")); });
  const scanned = Math.min(rows.length, Math.ceil(pp * 1.2 * rows.length));
  const open = phase === 0 ? null : rows.filter((x, i) => rowState(x, i) !== "confirmed" || isChg(x)).length;
  const r0 = before.risk_profile?.readiness_score ?? 22, r1 = after.risk_profile?.readiness_score ?? 64;
  const ready = phase < 3 ? r0 : phase === 3 ? Math.round(r0 + (r1 - r0) * clamp(pp * 1.2)) : r1;
  const perPhase = (ph: number) => lines.filter((l) => l.phase === ph);
  const shown = lines.filter((l) => { const same = perPhase(l.phase), k = same.indexOf(l); return p >= l.phase * 0.2 + 0.2 * (k + 0.35) / same.length; });

  return (
    <section ref={box} className={`station ${reduced ? "static" : ""}`} aria-label="Scan, flag, ask, confirm, watch">
      <div className="st-stick">
        <p className="eyebrow">The loop · click a step</p>
        <h2 className="st-sr">Scan. Flag. Ask. Confirm. Watch.</h2>
        <div className="st-rail" role="tablist" aria-label="The five steps">
          <i ref={beamEl} className="st-beam" style={{ width: "0%" }} />
          <div ref={botEl} className="st-bot" style={{ left: "10%" }}><RailBot /></div>
          {WORDS.map((w, i) => (
            <button key={w} role="tab" aria-selected={i === phase} className={`st-node ${i === phase ? "on" : i < phase ? "past" : ""}`} onClick={() => goto(i)}>
              <span className="st-dot">{i < phase ? "✓" : i + 1}</span><b>{w}</b>
            </button>
          ))}
        </div>
        <p className="st-blurb" key={phase}>{BLURB[phase]}</p>
        <div className="st-grid">
          <div className="st-col st-left">
            <small>{open === null ? "Scanning categories" : phase >= 4 ? "Open gaps · scope changed" : "Open gaps"}</small>
            <div className="st-count"><b>{open ?? scanned}</b><span>/ {rows.length}</span></div>
            <div className="st-tiles">{rows.map((x, i) => { const st = rowState(x, i); const hit = isChg(x); return <div key={x.id} className={`st-tile ${st} ${hit ? "chg" : ""}`}><i>{hit ? "△" : st === "confirmed" ? "✓" : st === "unclear" ? "!" : st === "missing" ? "○" : "·"}</i><span>{x.title}</span></div>; })}</div>
          <div className="st-ready"><div className="ring" style={{ "--ready": ready } as React.CSSProperties}><b>{ready}%</b></div><div><small>Quote readiness</small><b>{phase >= 4 ? "Re-quote needed" : ready >= 85 ? "Safe to quote" : ready >= 50 ? "Clarify before quoting" : "Do not quote blind"}</b></div></div>
          </div>
          <div className="st-col st-mid">
            <div className="st-card msg"><small>Client message</small>{phase === 0 && <i className="st-laser" style={{ top: `${clamp(pp * 1.1) * 100}%` }} />}<p><Marked text={sample} points={before.points} on={phase >= 1} /></p></div>
            <div className={`st-card reply ${phase >= 3 ? "in" : ""}`}><small>Client reply · via private link</small><p>{phase >= 3 ? reply : phase === 2 ? "Private link sent · awaiting reply…" : "Waiting for the private link…"}</p></div>
            <div className={`st-card change ${phase >= 4 ? "in" : ""}`}><small>Later message · watched for changes</small><p>{phase >= 4 ? demo.message : "Watching for the next message…"}</p>
              {phase >= 4 && <div className="st-chips">{demo.result.changes.map((c) => <em key={c.title} className="High">{c.title}</em>)}</div>}
              {phase >= 4 && demo.result.warning && <p className="st-warn">{demo.result.warning}</p>}</div>
          <div className="st-term" aria-label="Live verification"><small>LIVE VERIFICATION</small>{shown.slice(-3).map((l) => <div key={l.text} className={`ln ${l.kind}`}>{l.text}</div>)}</div>
          </div>
        </div>
        <i className="st-bar" style={{ width: `${p * 100}%` }} />
      </div>
    </section>
  );
}
