import { Component, lazy, Suspense, useEffect, useRef, useState } from "react";
import Stage, { Block } from "./Stage";
import Journey from "./Journey";
import Station from "./Station";
const Crew3D = lazy(() => import("./Crew3D"));

class Guard extends Component<{ fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
const use3d = (() => { try { return !!document.createElement("canvas").getContext("webgl2") && !matchMedia("(prefers-reduced-motion: reduce)").matches && innerWidth >= 760; } catch { return false; } })();

const DEMO: Block[] = ([
  ["Deliverable", "confirmed", "Low"], ["Style", "unclear", "Medium"], ["Content", "unclear", "Medium"],
  ["Deadline", "unclear", "High"], ["Budget", "missing", "High"], ["Pages", "missing", "High"],
  ["Features", "missing", "High"], ["Done", "missing", "High"],
] as const).map(([title, status, risk]) => ({ id: title, title, status, risk }));

const RISKS: Record<string, string> = {
  modern: "Whose idea of modern?",
  quickly: "Next week or next quarter?",
  nice: "Nice cannot be tested.",
  simple: "One page or ten?",
  "some photos and text later": "Who supplies it, and when?",
};
const MESSAGE = ["We need a ", "modern", " website built ", "quickly", " for our bakery. It should look ", "nice", " and be ", "simple", ". We'll send ", "some photos and text later", ". Can you give us a price?"];

const STEPS = [
  ["01", "Paste", "Drop in the client's message exactly as it arrived."],
  ["02", "Verify", "Every quote is checked in code against the original words."],
  ["03", "Expose", "Vague wording and missing decisions are ranked by risk."],
  ["04", "Settle", "Add the client's answers, then copy a brief with nothing invented."],
];

function Xray() {
  const [note, setNote] = useState("Move over the message to find what could cost you.");
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--x", `${e.clientX - box.left}px`);
    e.currentTarget.style.setProperty("--y", `${e.clientY - box.top}px`);
  };
  return (
    <section className="section reveal">
      <h2>One friendly message. <span>Five hidden risks.</span></h2>
      <div className="xray" onPointerMove={move}>
        <p>{MESSAGE.map((part) => RISKS[part]
          ? <button key={part} className="risky" onPointerEnter={() => setNote(RISKS[part])} onFocus={() => setNote(RISKS[part])} onClick={() => setNote(RISKS[part])}>{part}</button>
          : part)}</p>
      </div>
      <p className="xray-note" role="status">{note}</p>
    </section>
  );
}

export default function Landing({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [answered, setAnswered] = useState(0);
  useEffect(() => {
    const seen = new IntersectionObserver((entries) =>
      entries.forEach((e) => e.isIntersecting && e.target.classList.add("in")), { threshold: 0.15 });
    root.current?.querySelectorAll(".reveal").forEach((el) => seen.observe(el));
    return () => seen.disconnect();
  }, []);
  const blocks = DEMO.map((b, i) => (i > 0 && i <= answered ? { ...b, status: "confirmed" as const } : b));

  const legacy = (
    <>
      <section className="hero">
        <div>
          <p className="eyebrow">Evidence-first project briefs</p>
          <h1>Don’t quote <span>blind.</span></h1>
          <p className="lead">“Make it nice, quickly” is not a scope. See which unknowns will cost you money before you price the work.</p>
          <a className="cta" href="#try">Try it with your request ↓</a>
        </div>
        <div className="hero-stage">
          <Stage blocks={blocks} />
          <label className="slider">Illustration: drag to answer the client's open questions
            <input type="range" min={0} max={7} value={answered} onChange={(e) => setAnswered(+e.target.value)} />
          </label>
        </div>
      </section>
      <Journey />
    </>
  );
  return (
    <div ref={root}>
      {use3d ? <Guard fallback={legacy}><Suspense fallback={<div className="crew-loading">Loading the crew…</div>}><Crew3D /></Suspense></Guard> : legacy}
      <Station />
      <Xray />
      <section className="steps">
        {STEPS.map(([n, title, text]) => <article key={n} className="step reveal"><b>{n}</b><h3>{title}</h3><p>{text}</p></article>)}
      </section>
      <section id="try" className="section">{children}</section>
    </div>
  );
}
