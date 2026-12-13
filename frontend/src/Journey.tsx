import { useEffect, useMemo, useRef, useState } from "react";
import { readinessOf, savedFor, SAMPLES } from "./model";
import { runTour } from "./tour";

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const STEPS = [
  { at: 0, title: "A client message arrives", text: "Short, friendly, and full of unknowns." },
  { at: 0.12, title: "BriefReady scans every word", text: "A quote only counts if it is found, character for character, in the client's own text." },
  { at: 0.42, title: "Gaps are ranked by risk", text: "Missing and unclear decisions are listed, with the money risk of each." },
  { at: 0.64, title: "The radar finds what was never said", text: "Checked against what this type of project always needs." },
  { at: 0.84, title: "A verdict before you quote", text: "Clear, evidence-backed, and nothing invented." },
];

function Bot({ scanning }: { scanning: boolean }) {
  return (
    <svg className={`bot ${scanning ? "scanning" : ""}`} viewBox="0 0 120 130" aria-hidden="true">
      <line x1="60" y1="8" x2="60" y2="22" stroke="#e9ebf4" strokeWidth="4" /><circle cx="60" cy="7" r="6" fill="#8f9ae3" className="bot-led" />
      <rect x="14" y="36" width="10" height="28" rx="5" fill="#6e78cc" /><rect x="96" y="36" width="10" height="28" rx="5" fill="#6e78cc" />
      <rect x="21" y="19" width="78" height="62" rx="28" fill="#eceef5" />
      <rect x="29" y="28" width="62" height="43" rx="18" fill="#050507" />
      <rect x="39" y="39" width="15" height="21" rx="7" fill="#8f9ae3" className="bot-eye" /><rect x="66" y="39" width="15" height="21" rx="7" fill="#8f9ae3" className="bot-eye" />
      <path d="M53 63q7 5.5 14 0" stroke="#8f9ae3" strokeWidth="3" fill="none" strokeLinecap="round" />
      <ellipse cx="60" cy="101" rx="25" ry="21" fill="#eceef5" />
      <rect x="41" y="79" width="38" height="8" rx="4" fill="#6e78cc" />
      <circle cx="60" cy="101" r="8" fill="#fff" stroke="#6e78cc" strokeWidth="3" /><circle cx="60" cy="101" r="3.5" fill="#8f9ae3" />
      <circle cx="26" cy="104" r="7" fill="#eceef5" /><circle cx="94" cy="104" r="7" fill="#eceef5" />
      <ellipse cx="60" cy="126" rx="19" ry="3" fill="none" stroke="#8f9ae3" strokeWidth="2.5" />
    </svg>
  );
}

export default function Journey() {
  const sample = useMemo(() => (SAMPLES.find((s) => s.name.startsWith("Gym")) ?? SAMPLES[0]).text, []);
  const result = savedFor(sample)?.analysis;
  const box = useRef<HTMLElement>(null);
  const [p, setP] = useState(0);
  const [reduced] = useState(() => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    if (reduced) { setP(1); return; }
    const on = () => {
      const el = box.current; if (!el) return;
      const r = el.getBoundingClientRect();
      setP(clamp(-r.top / Math.max(1, r.height - innerHeight)));
    };
    on(); addEventListener("scroll", on, { passive: true }); addEventListener("resize", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); };
  }, [reduced]);

  const segs = useMemo(() => {
    if (!result) return [];
    const spans = result.points.flatMap((pt) => pt.spans.map(([s, e]) => ({ s, e, status: pt.status, title: pt.title })))
      .sort((a, b) => a.s - b.s).filter((x, i, arr) => i === 0 || x.s >= arr[i - 1].e);
    const out: { text: string; span?: (typeof spans)[number] }[] = []; let at = 0;
    for (const sp of spans) { if (sp.s > at) out.push({ text: sample.slice(at, sp.s) }); out.push({ text: sample.slice(sp.s, sp.e), span: sp }); at = sp.e; }
    if (at < sample.length) out.push({ text: sample.slice(at) });
    return out;
  }, [result, sample]);

  if (!result) return null;
  const scan = clamp((p - 0.12) / 0.28);
  const gaps = result.points.filter((x) => x.status !== "confirmed");
  const gapShown = Math.ceil(clamp((p - 0.42) / 0.2) * gaps.length);
  const radarMiss = (result.radar?.items ?? []).filter((i) => !i.present);
  const radarShown = Math.ceil(clamp((p - 0.64) / 0.18) * radarMiss.length);
  const ready = readinessOf(result.points, result.risk_profile);
  const verdict = result.risk_profile?.quote_confidence ?? "Do not quote blind";
  const step = [...STEPS].reverse().find((s) => p >= s.at) ?? STEPS[0];
  const total = sample.length; let seen = 0;

  const tour = () => runTour(box.current, { crewMs: 20000 });

  return (
    <>
      <div className="tour-cta"><button className="primary" onClick={tour}>▶ Watch the 20-second tour</button><small>or just keep scrolling</small></div>
      <section ref={box} className={`journey ${reduced ? "static" : ""}`} aria-label="How BriefReady reads a client request">
        <div className="j-stick">
          <div className="j-left">
            <Bot scanning={p > 0.1 && p < 0.45} />
            <div className="j-card">
              <small>Client message</small>
              <p>{segs.map((sg, i) => {
                const start = seen; seen += sg.text.length;
                if (!sg.span) return <span key={i}>{sg.text}</span>;
                const hit = start / total <= scan && scan > 0;
                return <mark key={i} className={hit ? `hit ${sg.span.status}` : ""}>{sg.text}{hit && <sup>{sg.span.status === "confirmed" ? "✓" : "!"}</sup>}</mark>;
              })}</p>
              <i className="beam" style={{ left: `${scan * 100}%`, opacity: scan > 0 && scan < 1 ? 1 : 0 }} />
            </div>
            <div className="j-caption" role="status"><b>{step.title}</b><span>{step.text}</span></div>
          </div>
          <div className="j-right">
            <div className="j-panel" style={{ opacity: p > 0.42 ? 1 : 0.15 }}>
              <h4>Needs an answer</h4>
              <ul>{gaps.slice(0, gapShown).map((g) => <li key={g.id} className={g.risk}><b>{g.title}</b><em className={g.risk}>{g.risk}</em></li>)}</ul>
            </div>
            <div className="j-panel" style={{ opacity: p > 0.64 ? 1 : 0.15 }}>
              <h4>Never mentioned · {result.radar?.label}</h4>
              <ul>{radarMiss.slice(0, radarShown).map((r) => <li key={r.id} className={r.severity}><b>{r.label}</b><em className={r.severity}>{r.severity}</em></li>)}</ul>
            </div>
            <div className={`j-verdict ${p > 0.84 ? "on" : ""}`}>
              <div className="ring" style={{ "--ready": ready } as React.CSSProperties}><b>{ready}%</b></div>
              <div><small>Verdict</small><h3>{verdict}</h3></div>
            </div>
          </div>
          <div className="j-bar" aria-hidden="true"><i style={{ width: `${p * 100}%` }} /></div>
        </div>
      </section>
    </>
  );
}
