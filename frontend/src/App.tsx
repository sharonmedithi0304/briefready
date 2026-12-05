import { useState } from "react";
import { analyze, brief, checklist, Point, questions, resolved, Result, Status } from "./model";

const SAMPLES = [
  ["Bakery", "Hi! We need a modern website built quickly for our bakery. It should look nice and be simple. We'll send some photos and text later. Can you give us a price?"],
  ["Gym", "Hey, we want a 4 pages website for our gym with a contact form and gallery. Budget is Rs. 25000. Need it ASAP."],
  ["Startup", "We need a simple dashboard with custom login and an admin panel. It should be real-time. Launch before 15 January."],
];
const TABS = { Brief: brief, Checklist: checklist, Questions: questions };

export default function App() {
  const [text, setText] = useState("");
  const [source, setSource] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState("");
  const [tab, setTab] = useState<keyof typeof TABS>("Brief");
  const [copied, setCopied] = useState("");

  async function run() {
    setBusy(true); setError("");
    try { setResult(await analyze(text)); setSource(text); setActive(""); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  const update = (id: string, change: Partial<Point>) => {
    setCopied("");
    setResult((r) => r && { ...r, points: r.points.map((p) => (p.id === id ? { ...p, ...change } : p)) });
  };

  const points = result?.points ?? [];
  const must = points.filter((p) => p.risk === "High");
  const ready = must.length ? Math.round((100 * must.filter(resolved).length) / must.length) : 100;
  const output = result ? TABS[tab](points) : "";

  async function copy() {
    try { await navigator.clipboard.writeText(output); setCopied("Copied"); }
    catch { setCopied("Copy failed. Select the text manually."); }
  }

  return (
    <main>
      <header>
        <h1>BriefReady</h1>
        <p>Know which unknowns will cost you money before you quote.</p>
      </header>

      <section className="panel">
        <label htmlFor="request">Paste the client request</label>
        <textarea id="request" rows={5} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} />
        <small>{text.length}/5000 · Text may be processed by Google Gemini. Do not paste confidential or personal data.</small>
        <div className="row">
          {SAMPLES.map(([name, sample]) => <button key={name} className="ghost" onClick={() => setText(sample)}>{name} sample</button>)}
          <button onClick={run} disabled={busy || text.trim().length < 10}>{busy ? "Analysing…" : "Analyse request"}</button>
        </div>
        {error && <p role="alert" className="alert">{error}</p>}
      </section>

      {result && (
        <>
          {result.warning && <p className="alert">{result.warning}</p>}
          <section className="panel">
            <div className="row between"><strong>Quote readiness</strong><span>{ready}% of high-risk decisions settled</span></div>
            <progress max={100} value={ready} aria-label="Quote readiness" />
            <div className="structure">
              {points.map((p) => (
                <button key={p.id} title={`${p.title}: ${p.status}`} aria-label={`${p.title}: ${p.status}`}
                  className={`block ${resolved(p) ? "confirmed" : p.status} ${resolved(p) ? "" : p.risk}`}
                  onClick={() => { setActive(p.id); document.getElementById(p.id)?.scrollIntoView({ block: "center" }); }}>{p.title}</button>
              ))}
            </div>
          </section>

          <div className="grid">
            <section className="panel sticky">
              <h2>Original request</h2>
              <p className="source"><Highlighted text={source} points={points} active={active} pick={setActive} /></p>
              {result.unclaimed.length > 0 && <><h3>Not covered by any point</h3><ul>{result.unclaimed.map((s, i) => <li key={i}>{s}</li>)}</ul></>}
              {result.rejected > 0 && <small>{result.rejected} unverifiable AI suggestion(s) discarded.</small>}
            </section>

            <section>
              {points.map((p) => (
                <article id={p.id} key={p.id} className={`card ${p.status} ${active === p.id ? "active" : ""}`} onClick={() => setActive(p.id)}>
                  <div className="row between">
                    <strong>{p.title}</strong>
                    <span className="row">
                      {p.status !== "confirmed" && <em className={p.risk}>{p.risk} risk</em>}
                      <select aria-label={`Status of ${p.title}`} value={p.status}
                        onChange={(e) => {
                          const status = e.target.value as Status;
                          update(p.id, { status, risk: status === "confirmed" ? "Low" : p.risk === "Low" ? "Medium" : p.risk,
                            question: p.question ?? `Can you confirm the details for ${p.title.toLowerCase()}?` });
                        }}>
                        <option value="confirmed" disabled={!p.quotes.length}>Confirmed</option>
                        <option value="unclear" disabled={!p.quotes.length}>Unclear</option>
                        <option value="missing">Missing</option>
                      </select>
                    </span>
                  </div>
                  {p.status !== "missing" && p.quotes.length > 0 && <blockquote>{p.quotes.map((q) => `“${q}”`).join(" · ")}</blockquote>}
                  {p.status !== "missing" && p.spans.length > 0 && <small className="context">In: {sentences(source, p.spans)}</small>}
                  {p.status === "missing" && p.asked && <blockquote>Client asked: “{p.asked}”</blockquote>}
                  {p.note && p.status !== "confirmed" && <small>{p.note}</small>}
                  <input aria-label={`Client answer for ${p.title}`} placeholder="Add the client's answer or your edit"
                    value={p.answer ?? ""} onChange={(e) => update(p.id, { answer: e.target.value })} />
                </article>
              ))}
            </section>
          </div>

          <section className="panel">
            <div className="row">
              {(Object.keys(TABS) as (keyof typeof TABS)[]).map((name) =>
                <button key={name} className={tab === name ? "" : "ghost"} onClick={() => { setTab(name); setCopied(""); }}>{name}</button>)}
              <button className="ghost" onClick={copy}>Copy</button>
              <span role="status">{copied}</span>
            </div>
            <pre>{output || "Nothing yet."}</pre>
          </section>
        </>
      )}
    </main>
  );
}

/** The original sentences containing the quotes, so short quotes keep their meaning. */
function sentences(text: string, spans: [number, number][]) {
  const chars = Array.from(text);
  const stop = (i: number) => ".!?\n".includes(chars[i]);
  return [...new Set(spans.map(([start, end]) => {
    while (start > 0 && !stop(start - 1)) start--;
    while (end < chars.length && !stop(end - 1)) end++;
    return chars.slice(start, end).join("").trim();
  }))].join(" ");
}

function Highlighted({ text, points, active, pick }: { text: string; points: Point[]; active: string; pick: (id: string) => void }) {
  // Python spans count code points, so split the same way.
  const chars = Array.from(text);
  const marked = points.flatMap((p) => [
    ...(p.status === "missing" ? [] : p.spans), ...(p.asked_span ? [p.asked_span] : []),
  ].map((span) => ({ p, span }))).sort((a, b) => a.span[0] - b.span[0]);
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const { p, span: [start, end] } of marked) {
    if (start < at) continue;
    parts.push(chars.slice(at, start).join(""));
    parts.push(<mark key={`${p.id}-${start}`} className={`${p.status} ${active === p.id ? "active" : ""}`}
      onClick={() => { pick(p.id); document.getElementById(p.id)?.scrollIntoView({ block: "center" }); }}>{chars.slice(start, end).join("")}</mark>);
    at = end;
  }
  parts.push(chars.slice(at).join(""));
  return <>{parts}</>;
}
