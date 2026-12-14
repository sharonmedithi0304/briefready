import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useBackButton, type Place } from "./useBackButton";
import Board from "./Board";
import Radar from "./Radar";
import Particles from "./Particles";
import Compare from "./Compare";
import Dashboard from "./Dashboard";
import Mic from "./Mic";
import Landing from "./Landing";
import Proof from "./Proof";
import Companion from "./robot/Companion";
import type { Screen } from "./robot/context";
import Sheet from "./Sheet";
import Stage from "./Stage";
import Worlds from "./Worlds";
import { kindOf } from "./forks";
import { analyze, brief, BriefRecord, byCategory, loadHistory, SAMPLES, saveHistory, savedFor, checklist, Point, questions, resolved, Result, reviewRisk, Status, warmupServer } from "./model";

const TABS = { Brief: brief, Checklist: checklist, Questions: questions };

// The tour runs a sample that still has open questions, so there is something to ask the client.
const TOUR_SAMPLE = SAMPLES.find((s) => s.name === "Gym") ?? SAMPLES[0];

export default function App() {
  const [text, setText] = useState("");
  const [source, setSource] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [slowNotice, setSlowNotice] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [active, setActive] = useState("");
  const [hover, setHover] = useState("");
  const [view, setView] = useState<"worlds" | "evidence" | "board" | "compare" | "radar">("worlds");
  const [showDashboard, setShowDashboard] = useState(false);
  const [history, setHistory] = useState<BriefRecord[]>(() => loadHistory());
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [tab, setTab] = useState<keyof typeof TABS>("Brief");
  const [copied, setCopied] = useState("");
  const dirty = useRef(false);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = "dark";
    try { localStorage.removeItem("br-theme"); } catch { /* storage unavailable */ }
  }, []);

  // Each new screen starts at the top, even after jumping to the form with #try.
  const screen = showDashboard ? "dashboard" : result ? view : "landing";
  useEffect(() => {
    saveHistory(history);
  }, [history]);

  // Every brief shown in this visit, so the browser's Back arrow can bring it back with its answers.
  const briefs = useRef(new Map<string, { result: Result; saved: boolean; recordId: string | null }>());
  if (result) briefs.current.set(source, { result, saved, recordId: activeRecordId });

  function restore({ screen: to, key }: Place): Place {
    const current = result ? source : "";
    const record = history.find((r) => r.source === key); // survives a page reload
    const brief = briefs.current.get(key) ?? (record && { result: record.result, saved: record.saved, recordId: record.id });
    setShowDashboard(to === "dashboard");
    if (to === "landing" || (to !== "dashboard" && !brief)) {
      setShowDashboard(false); setResult(null);
      return { screen: "landing", key: "" };
    }
    if (to !== "dashboard") setView(to);
    if (!brief || key === current) return { screen: to, key: current };
    dirty.current = false;
    setResult(brief.result); setSource(key); setText(key); setSaved(brief.saved); setActiveRecordId(brief.recordId); setActive("");
    return { screen: to, key };
  }
  useBackButton(screen, result ? source : "", restore);

  // Pre-warm the backend (e.g. Render cold start) before the user clicks Analyse.
  useEffect(() => {
    warmupServer();
  }, []);

  // Show a helpful note if analysis takes >4s (typical during server cold start).
  useEffect(() => {
    if (!busy) {
      setSlowNotice(false);
      return;
    }
    const timer = setTimeout(() => setSlowNotice(true), 4000);
    return () => clearTimeout(timer);
  }, [busy]);

  // Debounced live risk review via /api/risk-review when the user edits answers or statuses.
  useEffect(() => {
    if (!result || !dirty.current) return;
    const timer = setTimeout(() => {
      dirty.current = false;
      reviewRisk(result.points, source)
        .then(({ risk_profile }) => {
          setResult((r) => {
            if (!r) return r;
            const next = { ...r, risk_profile };
            if (activeRecordId) {
              setHistory((h) => h.map((rec) => (rec.id === activeRecordId ? { ...rec, result: next, updatedAt: new Date().toISOString() } : rec)));
            }
            return next;
          });
        })
        .catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [result?.points, source, activeRecordId]);

  function recordBrief(briefSource: string, found: Result, isSaved: boolean) {
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const entry: BriefRecord = { id, source: briefSource, result: found, saved: isSaved, updatedAt: new Date().toISOString() };
    setActiveRecordId(id);
    setHistory((prev) => [entry, ...prev.filter((r) => r.source !== briefSource)].slice(0, 20));
  }

  async function analyzeInput(inputText: string, stayOnDashboard = false) {
    setBusy(true); setError("");
    try {
      const hit = savedFor(inputText);
      if (hit) await new Promise((r) => setTimeout(r, 200));
      const found = hit ? hit.analysis : await analyze(inputText);
      setSaved(!!hit);
      dirty.current = false;
      setResult(found); setSource(inputText); setText(inputText); setActive("");
      recordBrief(inputText, found, !!hit);
      if (!stayOnDashboard) {
        setShowDashboard(false);
        setView(kindOf(found.points) ? "worlds" : "evidence");
        scrollTo(0, 0);
      }
    }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function run() {
    await analyzeInput(text, false);
  }

  function loadSampleOnDashboard(sampleText: string) {
    const hit = savedFor(sampleText);
    if (!hit) {
      void analyzeInput(sampleText, true);
      return;
    }
    setError("");
    setSaved(true);
    dirty.current = false;
    setResult(hit.analysis); setSource(sampleText); setText(sampleText); setActive("");
    recordBrief(sampleText, hit.analysis, true);
  }

  // Screen changes asked for by the companion (guided tour and its "Next" button). It never discards the brief.
  function go(to: Screen) {
    setShowDashboard(to === "dashboard");
    if (to !== "dashboard" && to !== "landing") setView(to);
    scrollTo(0, 0);
  }

  function adopt(next: Result, nextSource: string) {
    const carried = next.points.map((p) => {
      const old = result?.points.find((o) => o.category === p.category && o.answer?.trim());
      return old && !p.answer ? { ...p, answer: old.answer } : p;
    });
    const adopted = { ...next, points: carried };
    dirty.current = false;
    setResult(adopted); setSource(nextSource); setText(nextSource); setActive("");
    recordBrief(nextSource, adopted, false);
    setShowDashboard(false);
    setView("evidence"); scrollTo(0, 0);
  }
  const update = (id: string, change: Partial<Point>) => {
    setCopied("");
    dirty.current = true;
    setResult((r) => {
      if (!r) return r;
      const next = { ...r, points: r.points.map((p) => (p.id === id ? { ...p, ...change } : p)) };
      if (activeRecordId) {
        setHistory((h) => h.map((rec) => (rec.id === activeRecordId ? { ...rec, result: next, updatedAt: new Date().toISOString() } : rec)));
      }
      return next;
    });
  };

  const points = result?.points ?? [];
  const kind = kindOf(points);
  const high = points.filter((p) => p.risk === "High");
  const fallbackReady = high.length ? Math.round((100 * high.filter(resolved).length) / high.length) : 100;
  const profile = result?.risk_profile;
  const ready = profile ? profile.readiness_score : fallbackReady;
  const compoundRisks = profile?.compound_risks ?? [];
  const apiMeta = result?.api_meta;
  const output = result ? TABS[tab](points) : "";
  const count = (status: Status) => points.filter((p) => (resolved(p) ? "confirmed" : p.status) === status).length;

  async function copy() {
    try { await navigator.clipboard.writeText(output); setCopied("Copied"); }
    catch { setCopied("Copy failed. Select the text manually."); }
  }
  function focus(id: string) {
    setActive(id);
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  }

  const composer = (
    <div className="composer">
      <h2>Your turn. <span>Paste the request.</span></h2>
      <div className="panel">
        <label htmlFor="request">Client message</label>
        <div className="ta-wrap"><textarea id="request" rows={6} maxLength={5000} value={text} onFocus={() => warmupServer()} onChange={(e) => { warmupServer(); setText(e.target.value); }} placeholder="Hi! We need a website…" /><Mic value={text} onChange={(t) => { warmupServer(); setText(t); }} /></div>
        <small>{text.length}/5000 · Text may be processed by Google Gemini. Do not paste confidential or personal data.</small>
        <div className="row">
          {SAMPLES.map((s) => <button key={s.name} className="ghost" onClick={() => setText(s.text)}>{s.name} sample</button>)}
          <button className="primary" onClick={run} disabled={busy || text.trim().length < 10}>{busy ? "Analysing…" : "Analyse request"}</button>
        </div>
        <ol className="guide" aria-label="Try this in 60 seconds">
          <li><b>Pick a sample</b> and press Analyse. Vague words and missing facts are flagged, never guessed.</li>
          <li><b>Hover a card</b> to see the exact quote it came from, or click a 3D block.</li>
          <li><b>Try to fool it</b> in Proof: type something the client never said and watch it get rejected.</li>
          <li><b>Answer the forks</b> in Two worlds, then open <b>Export PDF</b> for the client-ready summary.</li>
        </ol>
        {busy && <div className="scan" role="status"><span>{slowNotice ? "Waking up server and analysing request…" : "Reading, verifying quotes and ranking risks…"}</span></div>}
        {error && <p role="alert" className="alert">{error}</p>}
      </div>
    </div>
  );

  const card = (p: Point) => (
    <article id={p.id} key={p.id} className={`card ${resolved(p) ? "confirmed" : p.status} ${active === p.id ? "active" : ""}`} onClick={() => setActive(p.id)}
      onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover("")}>
      <div className="row between">
        <strong>{p.title}</strong>
        <span className="row tight">
          {!resolved(p) && <em className={p.risk}>{p.risk}</em>}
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
      {p.status === "missing" && p.asked && <blockquote>Client asked: “{p.asked}”</blockquote>}
      {active === p.id && p.status !== "missing" && p.spans.length > 0 && <small className="context">In: {sentences(source, p.spans)}</small>}
      {p.note && p.status !== "confirmed" && <small>{p.note}</small>}
      {!resolved(p) && p.risk_factors && p.risk_factors.length > 0 && (
        <div className="factors">{p.risk_factors.slice(0, 3).map((f) => <span key={f} className="factor">{f}</span>)}</div>
      )}
      {p.status === "missing" && !p.asked && hover === p.id && <small className="gap-note">Nothing in the request to highlight: that is the gap.</small>}
      {!resolved(p) && p.question && <p className="ask">Ask: {p.question}</p>}
      <input aria-label={`Client answer for ${p.title}`} placeholder="Add the client's answer or your edit"
        value={p.answer ?? ""} onChange={(e) => update(p.id, { answer: e.target.value })} />
    </article>
  );

  // Grouping ignores answers so a card never jumps away while it is being typed in.
  const groups: [string, Point[]][] = [
    ["Ask before quoting", points.filter((p) => p.status !== "confirmed" && p.risk === "High")],
    ["Can wait until kickoff", points.filter((p) => p.status !== "confirmed" && p.risk !== "High")],
    ["Confirmed by the request", points.filter((p) => p.status === "confirmed")],
  ];

  return (
    <>
      <Particles />
      {/* Outside the screen switch, so it stays mounted across every view. */}
      <Companion screen={screen} busy={busy} error={error} warning={result?.warning ?? ""} text={text} source={result ? source : ""} points={points} ready={ready} alerts={compoundRisks}
        hasWorlds={!!kind} go={go} demo={() => analyzeInput(TOUR_SAMPLE.text)} />
      <nav>
        <b className="brand" onClick={() => { setShowDashboard(false); scrollTo(0, 0); }}>Brief<span>Ready</span></b>
        {result
          ? <div className="row tight">
              <button className={`ghost ${showDashboard ? "on" : ""}`} aria-pressed={showDashboard}
                onClick={() => { setShowDashboard(true); scrollTo(0, 0); }}>Dashboard</button>
              {([["worlds", "Two worlds"], ["evidence", "Evidence"], ["board", "Risk board"], ["compare", "Client reply"], ["radar", "Radar"]] as const)
                .filter(([v]) => v !== "worlds" || kind)
                .map(([v, label]) => <button key={v} className={`ghost ${!showDashboard && view === v ? "on" : ""}`} aria-pressed={!showDashboard && view === v} onClick={() => { setShowDashboard(false); setView(v); scrollTo(0, 0); }}>{label}</button>)}
              <button className="ghost" onClick={() => { setShowDashboard(false); setResult(null); setText(""); setActiveRecordId(null); scrollTo(0, 0); }}>New request</button>
            </div>
          : <div className="row tight">
              <a href="#try" onClick={() => setShowDashboard(false)}>Start</a>
              <button className={`ghost ${showDashboard ? "on" : ""}`} aria-pressed={showDashboard} onClick={() => { setShowDashboard(!showDashboard); scrollTo(0, 0); }}>
                Dashboard
              </button>
            </div>}
      </nav>
      {showDashboard ? (
        <main className="workspace solo">
          <Dashboard
            activeId={activeRecordId}
            source={source}
            result={result}
            history={history}
            busy={busy}
            error={error}
            onQuickAnalyze={(t) => analyzeInput(t, true)}
            onLoadSample={loadSampleOnDashboard}
            onSelectRecord={(rec, targetView) => {
              setActiveRecordId(rec.id);
              setResult(rec.result);
              setSource(rec.source);
              setText(rec.source);
              setSaved(rec.saved);
              setActive("");
              if (targetView && targetView !== "dashboard") {
                setShowDashboard(false);
                setView(targetView);
              }
              scrollTo(0, 0);
            }}
            onDeleteRecord={(id) => {
              setHistory((h) => h.filter((r) => r.id !== id));
              if (activeRecordId === id) setActiveRecordId(null);
            }}
            onClearHistory={() => {
              setHistory([]);
              setActiveRecordId(null);
              saveHistory([]);
            }}
            onNavigate={(v) => { setShowDashboard(false); setView(v); scrollTo(0, 0); }}
            onFocusCard={focus}
          />
          {result && <Sheet points={points} />}
        </main>
      ) : !result ? <main><Landing>{composer}</Landing></main> : view === "board" ? (
        <main className="workspace solo">
          {result.warning && <p className="alert wide">{result.warning}</p>}
          <Board result={result} points={points} />
          <Sheet points={points} />
        </main>
      ) : view === "radar" ? (
        <main className="workspace solo"><Radar source={source} radar={result.radar} /><Sheet points={points} /></main>
      ) : view === "compare" ? (
        <main className="workspace solo">
          <Compare key={source} source={source} saved={saved} points={points} result={result} adopt={adopt} />
          <Sheet points={points} />
        </main>
      ) : view === "worlds" && kind ? (
        <main className="workspace solo">
          {result.warning && <p className="alert wide">{result.warning}</p>}
          <Worlds key={source} kind={kind} source={source} points={points} update={update} evidence={() => { setView("evidence"); scrollTo(0, 0); }} />
          <Sheet points={points} />
        </main>
      ) : (
        <main className="workspace">
          {result.warning && <p className="alert wide">{result.warning}</p>}
          <div className="meter wide">
            <div className="ring" style={{ "--ready": ready } as React.CSSProperties}><b>{ready}%</b></div>
            <div>
              <div className="row tight">
                <strong>Quote readiness</strong>
                {profile && <em className={profile.overall_risk}>{profile.quote_confidence}</em>}
              </div>
              <small>
                {profile ? `Risk index ${profile.total_risk_score}/100 · ` : "High-risk decisions settled · "}
                {apiMeta ? (apiMeta.model === "saved-sample" ? "Saved sample · quotes verified by the engine" : `${apiMeta.mode === "ai" ? `AI (${apiMeta.model})` : "Rules fallback"} · ${apiMeta.latency_ms}ms`) : "High-risk decisions settled"}
              </small>
            </div>
            <ul>
              <li className="confirmed"><b>{count("confirmed")}</b> Confirmed</li>
              <li className="unclear"><b>{count("unclear")}</b> Unclear</li>
              <li className="missing"><b>{count("missing")}</b> Missing</li>
            </ul>
          </div>

          {compoundRisks.length > 0 && (
            <section className="panel wide risk-intel" aria-label="Compound risk intelligence">
              <div className="row between">
                <h3>Risk intelligence alerts <span>({compoundRisks.length})</span></h3>
                <small>Cross-category quoting traps detected from verified quotes and gaps</small>
              </div>
              <div className="risk-grid">
                {compoundRisks.map((cr) => {
                  const target = points.find((p) => cr.categories.includes(p.category) && !resolved(p));
                  return (
                    <article key={cr.id} className={`risk-alert ${cr.severity}`}>
                      <div className="row between">
                        <strong>{cr.title}</strong>
                        <em className={cr.severity}>{cr.severity}</em>
                      </div>
                      <p>{cr.detail}</p>
                      <small>{cr.action}</small>
                      <button className="ghost tight-btn" onClick={() => explainInScout(cr.id)}>Explain this</button>
                      {target && <button className="ghost tight-btn" onClick={() => focus(target.id)}>Inspect {target.title} →</button>}
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          <section className="column">
            <div className="panel">
              <h2>Original request</h2>
              <p className="source"><Highlighted text={source} points={points} active={hover || active} pick={focus} hover={setHover} /></p>
              {result.unclaimed.length > 0 && <><h3>Not covered by any point</h3><ul>{result.unclaimed.map((s, i) => <li key={i}>{s}</li>)}</ul></>}
            </div>
            <Proof key={source} source={source} discarded={result.discarded} />
          </section>

          <section className="column" data-stage="classification">
            {groups.map(([title, items]) => items.length > 0 &&
              <div key={title}><h3 className="group">{title} <span>{items.length}</span></h3>{items.map(card)}</div>)}
          </section>

          <section className="column">
            <div className="panel flush">
              <Stage active={byCategory(points).find((r) => r.category === points.find((p) => p.id === (hover || active))?.category)?.id} pick={focus}
                blocks={byCategory(points).map((p) => ({ id: p.id, title: p.title, risk: p.risk, status: resolved(p) ? "confirmed" : p.status }))} />
              <small className="hint">Solid = settled · Glass = unclear · Outline = missing. Click a block.</small>
            </div>
            <div className="panel" data-stage="results">
              <div className="row tight">
                {(Object.keys(TABS) as (keyof typeof TABS)[]).map((name) =>
                  <button key={name} className={tab === name ? "primary" : "ghost"} onClick={() => { setTab(name); setCopied(""); }}>{name}</button>)}
                <button className="ghost" onClick={copy}>Copy</button>
                <button className="primary" onClick={() => print()}>Export PDF</button>
              </div>
              <small role="status">{copied}</small>
              <pre>{output || "Nothing yet."}</pre>
            </div>
          </section>
          <Sheet points={points} />
        </main>
      )}
    </>
  );
}

const explainInScout = (id: string) => dispatchEvent(new CustomEvent("br-explain", { detail: { id } }));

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

function Highlighted({ text, points, active, pick, hover }: {
  text: string; points: Point[]; active: string; pick: (id: string) => void; hover: (id: string) => void;
}) {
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
      onClick={() => pick(p.id)} onMouseEnter={() => hover(p.id)} onMouseLeave={() => hover("")}>{chars.slice(start, end).join("")}</mark>);
    at = end;
  }
  parts.push(chars.slice(at).join(""));
  return <>{parts}</>;
}
