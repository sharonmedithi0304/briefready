import { useEffect, useMemo, useRef, useState } from "react";
import { SAMPLES, savedFor, replyFor, type Point } from "./model";
import { PHASES } from "./robot/guide";

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const WORDS = PHASES.map(([word]) => word);
const BLURB = PHASES.map(([, text]) => text);
const SCANNED = 0.8; // of the first fifth: after this the scan is complete and flagging starts at once
const phaseAt = (p: number) => (p * 5 >= SCANNED && p * 5 < 1 ? 1 : Math.min(4, Math.floor(p * 5)));
type Line = { phase: number; text: string; kind: "ok" | "bad" | "info" | "warn" };

/** Highlights the quoted spans of a point list inside the text. */
function RailBot() {
  return (
    <svg viewBox="0 0 110 84" width="100%" height="100%" aria-hidden="true">
      <g className="rb-body">
        <line x1="55" y1="6" x2="55" y2="13" stroke="#e9ebf4" strokeWidth="3" /><circle className="rb-tip" cx="55" cy="5" r="4" fill="#8f9ae3" />
        <rect x="28" y="20" width="7" height="17" rx="3" fill="#6e78cc" /><rect x="75" y="20" width="7" height="17" rx="3" fill="#6e78cc" />
        <rect x="33" y="11" width="44" height="34" rx="16" fill="#eceef5" />
        <rect x="37" y="16" width="36" height="24" rx="10" fill="#050507" />
        <rect className="rb-eye" x="43" y="22" width="8" height="11" rx="4" fill="#8f9ae3" /><rect className="rb-eye" x="59" y="22" width="8" height="11" rx="4" fill="#8f9ae3" />
        <path d="M51 35.5q4 3.2 8 0" stroke="#8f9ae3" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <ellipse cx="55" cy="58" rx="17" ry="14" fill="#eceef5" />
        <rect x="43" y="43" width="24" height="5" rx="2.5" fill="#6e78cc" />
        <circle cx="55" cy="58" r="5.5" fill="#fff" stroke="#6e78cc" strokeWidth="2.5" /><circle cx="55" cy="58" r="2.2" fill="#8f9ae3" />
        <g className="rb-arm"><path d="M71 52 L86 52 L99 47" stroke="#e9ebf4" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" /><circle cx="73" cy="52" r="5" fill="#6e78cc" />
          <g className="rb-claw"><circle cx="100" cy="47" r="5.5" fill="#eceef5" /><path className="rb-c2" d="M101 49 L107 54" stroke="#cfd3e4" strokeWidth="4" strokeLinecap="round" /></g></g>
        <path d="M39 52 L30 61" stroke="#e9ebf4" strokeWidth="5" strokeLinecap="round" /><circle cx="39" cy="52" r="5" fill="#6e78cc" /><circle cx="28" cy="63" r="4.5" fill="#eceef5" />
      </g>
      <ellipse cx="55" cy="77" rx="17" ry="4" fill="none" stroke="#8f9ae3" strokeWidth="2.5" />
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
  const beamEl = useRef<HTMLElement>(null), botEl = useRef<HTMLDivElement>(null), pRef = useRef(0);
  pRef.current = p;
  // Rover and beam follow scroll progress directly every frame (own easing), so clicks, tours and trackpad scrolling all move them in lockstep
  useEffect(() => {
    let raf = 0, cur = -1, vis = true; const el = box.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; }, { rootMargin: "200px" }); io.observe(el);
    const tick = () => {
      raf = requestAnimationFrame(tick); if (!vis) return;
      let pr = pRef.current; if (!reducedRef.current) { const r = el.getBoundingClientRect(); pr = clamp(-r.top / Math.max(1, r.height - innerHeight)); }
      const target = phaseAt(pr) / 4; cur = cur < 0 ? target : cur + (target - cur) * 0.2; if (Math.abs(target - cur) < 0.0005) cur = target;
      if (botEl.current) botEl.current.style.left = `${10 + 80 * cur}%`; if (beamEl.current) beamEl.current.style.width = `${cur * 80}%`;
    };
    raf = requestAnimationFrame(tick); return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, []);
  const goto = (i: number) => {
    const el = box.current; if (!el) return;
    if (reduced) { setP(i * 0.2 + 0.1); return; }
    const y = el.getBoundingClientRect().top + scrollY + (el.offsetHeight - innerHeight) * (i * 0.2 + 0.1);
    const root = document.documentElement, prev = root.style.scrollBehavior; root.style.scrollBehavior = "auto"; scrollTo({ top: y, behavior: "auto" }); root.style.scrollBehavior = prev;
  };
  const [reduced] = useState(() => !!matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const reducedRef = useRef(reduced);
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
    L.push({ phase: 2, kind: "info", text: "→ client link created · private · expires in 7 days" }, { phase: 2, kind: "info", text: "… private link sent · awaiting the client's reply" }, { phase: 3, kind: "info", text: "← client answered in their own words" });
    const start = sample.length + 15;
    after.points.filter((x) => x.status === "confirmed" && x.spans.some(([s]) => s >= start)).slice(0, 4).forEach((x) => L.push({ phase: 3, kind: "ok", text: `✓ verified "${x.quotes[0].slice(0, 34)}" → ${x.title.toLowerCase()}` }));
    L.push({ phase: 3, kind: "info", text: `◆ readiness ${before.risk_profile?.readiness_score ?? 22}% → ${after.risk_profile?.readiness_score ?? 64}%` });
    L.push({ phase: 4, kind: "info", text: "$ watch: new client message received" });
    demo.result.changes.forEach((c) => L.push({ phase: 4, kind: "bad", text: `! ${c.title}` }));
    L.push({ phase: 4, kind: "bad", text: `▲ ${demo.result.verdict.toUpperCase()} · re-quote before accepting` });
    return L;
  }, [before, after, demo, sample]);

  // Tell the companion which step is on screen, while the section fills the middle of the window.
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: "-45% 0px -45% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const step = phaseAt(p);
  useEffect(() => { dispatchEvent(new CustomEvent("br-phase", { detail: inView ? step : -1 })); }, [step, inView]);

  if (!before || !after || !demo) return null;
  const phase = step, q = p * 5;
  const pp = phase === 0 ? q / SCANNED : phase === 1 ? clamp((q - SCANNED) / (2 - SCANNED)) : p >= 1 ? 1 : q % 1;
  const rows = before.points;
  const b4 = (x: Point) => x.status === "confirmed";
  const afterOk = new Set(after.points.filter((x) => x.status === "confirmed").map((x) => x.category));
  const confirming = rows.filter((x) => !b4(x) && afterOk.has(x.category));
  const doneCount = phase === 3 ? Math.ceil(pp * 1.25 * confirming.length) : phase > 3 ? confirming.length : 0;
  const doneSet = new Set(confirming.slice(0, doneCount).map((x) => x.category));
  const rowState = (x: Point, i: number) => {
    if (phase === 0) return i < Math.ceil(pp * rows.length) ? "scan" : "idle";
    if (b4(x) || doneSet.has(x.category)) return "confirmed";
    return x.status;
  };
  const isChg = (x: Point) => phase >= 4 && demo.result.changes.some((c) => { const t = c.title.toLowerCase(); return t.includes(x.category.toLowerCase().slice(0, 5)) || (x.category === "scope" && t.includes("pages")); });
  const scanned = Math.min(rows.length, Math.ceil(pp * rows.length));
  const open = phase === 0 ? null : rows.filter((x, i) => rowState(x, i) !== "confirmed" || isChg(x)).length;
  const r0 = before.risk_profile?.readiness_score ?? 22, r1 = after.risk_profile?.readiness_score ?? 64;
  const ready = phase < 3 ? r0 : phase === 3 ? Math.round(r0 + (r1 - r0) * clamp(pp * 1.2)) : r1;
  const perPhase = (ph: number) => lines.filter((l) => l.phase === ph);
  const shown = lines.filter((l) => { const same = perPhase(l.phase); return l.phase < phase || (l.phase === phase && pp >= (0.6 * same.indexOf(l)) / same.length); });

  return (
    <section ref={box} className={`station ${reduced ? "static" : ""}`} aria-label="Scan, flag, ask, confirm, watch">
      <div className="st-stick">
        <p className="eyebrow">The loop · click a step</p>
        <h2 className="st-sr">Scan. Flag. Ask. Confirm. Watch.</h2>
        <div className="st-rail" role="tablist" aria-label="The five steps">
          <i ref={beamEl} className="st-beam" style={{ width: `${phase * 20}%` }} />
          <div ref={botEl} className="st-bot" style={{ left: `${10 + 20 * phase}%` }}><RailBot /></div>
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
            <div className="st-card msg"><small>Client message</small>{phase === 0 && <i className="st-laser" style={{ top: `${clamp(pp) * 100}%` }} />}<p><Marked text={sample} points={before.points} on={phase >= 1} /></p></div>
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
