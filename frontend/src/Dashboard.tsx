import { useEffect, useMemo, useState } from "react";
import { kindOf } from "./forks";
import {
  BriefRecord,
  byCategory,
  clientFollowUp,
  fetchHealth,
  HealthStatus,
  Point,
  readinessOf,
  resolved,
  Result,
  Risk,
  Rubric,
  rubric,
  SAMPLES,
  savedFor,
} from "./model";

type Filter = "all" | "blind" | "clarify" | "safe";

function confidenceOf(result: Result, points: Point[]): string {
  if (result.risk_profile?.quote_confidence) return result.risk_profile.quote_confidence;
  const ready = readinessOf(points);
  const hasHighOpen = points.some((p) => !resolved(p) && p.risk === "High");
  if (hasHighOpen && ready < 60) return "Do not quote blind";
  if (hasHighOpen || ready < 85) return "Clarify before quoting";
  return "Safe to quote";
}

function overallRiskOf(result: Result, points: Point[]): Risk {
  if (result.risk_profile?.overall_risk) return result.risk_profile.overall_risk;
  if (points.some((p) => !resolved(p) && p.risk === "High")) return "High";
  if (points.some((p) => !resolved(p) && p.risk === "Medium")) return "Medium";
  return "Low";
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return iso;
  }
}

export default function Dashboard({
  activeId,
  source,
  result,
  history,
  busy,
  error,
  onQuickAnalyze,
  onLoadSample,
  onSelectRecord,
  onDeleteRecord,
  onClearHistory,
  onNavigate,
  onFocusCard,
}: {
  activeId: string | null;
  source: string;
  result: Result | null;
  history: BriefRecord[];
  busy: boolean;
  error: string;
  onQuickAnalyze: (text: string) => Promise<void>;
  onLoadSample: (sampleText: string) => void;
  onSelectRecord: (record: BriefRecord, targetView?: "worlds" | "evidence" | "board" | "compare" | "dashboard") => void;
  onDeleteRecord: (id: string) => void;
  onClearHistory: () => void;
  onNavigate: (view: "worlds" | "evidence" | "board" | "compare" | "radar") => void;
  onFocusCard: (id: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [copiedReply, setCopiedReply] = useState("");
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [rub, setRub] = useState<Rubric | null>(null);

  function refreshSystem() {
    setHealthError(false);
    fetchHealth().then(setHealth).catch(() => setHealthError(true));
    rubric().then(setRub).catch(() => {});
  }

  useEffect(() => {
    refreshSystem();
  }, []);

  // Never greet a first-time visitor with an empty screen: open on the saved Gym sample.
  useEffect(() => {
    if (!result) onLoadSample((SAMPLES.find((x) => x.name.startsWith("Gym")) ?? SAMPLES[0]).text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stats = useMemo(() => {
    if (!history.length) return { total: 0, avgReady: 0, blocked: 0, readyCount: 0, openHigh: 0 };
    let readySum = 0;
    let blocked = 0;
    let readyCount = 0;
    let openHigh = 0;
    for (const rec of history) {
      const pts = rec.result.points;
      const r = readinessOf(pts, rec.result.risk_profile);
      const conf = confidenceOf(rec.result, pts);
      readySum += r;
      if (conf === "Do not quote blind") blocked += 1;
      else if (conf === "Safe to quote") readyCount += 1;
      openHigh += pts.filter((p) => !resolved(p) && p.risk === "High").length;
    }
    return {
      total: history.length,
      avgReady: Math.round(readySum / history.length),
      blocked,
      readyCount,
      openHigh,
    };
  }, [history]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((rec) => {
      if (q && !rec.source.toLowerCase().includes(q)) return false;
      if (filter === "all") return true;
      const conf = confidenceOf(rec.result, rec.result.points);
      if (filter === "blind") return conf === "Do not quote blind";
      if (filter === "clarify") return conf === "Clarify before quoting";
      return conf === "Safe to quote";
    });
  }, [history, search, filter]);

  const activePoints = result?.points ?? [];
  const activeCategories = useMemo(() => byCategory(activePoints), [activePoints]);
  const activeConfidence = result ? confidenceOf(result, activePoints) : "";
  const activeRisk = result ? overallRiskOf(result, activePoints) : "Low";
  const activeReady = result ? readinessOf(activePoints, result.risk_profile) : 0;
  const followUpText = useMemo(() => (result ? clientFollowUp(activePoints) : ""), [result, activePoints]);
  const hasWorlds = result ? !!kindOf(activePoints) : false;

  async function copyFollowUp() {
    try {
      await navigator.clipboard.writeText(followUpText);
      setCopiedReply("Copied client message");
    } catch {
      setCopiedReply("Copy failed. Select the text manually.");
    }
  }

  async function submitQuick(e: React.FormEvent) {
    e.preventDefault();
    if (draft.trim().length < 10 || busy) return;
    await onQuickAnalyze(draft);
    setDraft("");
  }

  return (
    <div className="dash">
      <header className="dash-head">
        <div>
          <p className="eyebrow">Scope &amp; quote control center</p>
          <h1>Brief <span>Dashboard</span></h1>
          <p className="quote-line">Track checked client requests, inspect category gaps, monitor API readiness, and generate polite follow-ups before quoting.</p>
        </div>
        <div className="row tight">
          {result && (
            <button className="primary" onClick={() => print()}>Export PDF</button>
          )}
        </div>
      </header>

      {result && (
        <section className="hero-card" data-explain="dash-verdict">
          <div className="hero-main">
            <p className="eyebrow">Verdict for this client request</p>
            <h2 className={`verdict-big ${activeRisk}`}>{activeConfidence}</h2>
            <p className="dash-excerpt">“{source.length > 150 ? `${source.slice(0, 150)}…` : source}”</p>
            <div className="row tight">
              <button className="primary" onClick={() => onNavigate("evidence")}>See the evidence</button>
              <button className="ghost" onClick={() => onNavigate("compare")}>Send client questions</button>
            </div>
            <small>Every “confirmed” item is backed by an exact quote from the client’s own words.</small>
          </div>
          <div className="hero-ring" style={{ "--ready": activeReady } as React.CSSProperties}>
            <div className="ring big"><b>{activeReady}%</b></div>
            <small>quote readiness</small>
          </div>
        </section>
      )}

      {result && (
        <div className="feat-cards">
          <button className="feat" onClick={() => onNavigate("radar")}>
            <small>Omission radar</small>
            <b>{result.radar?.type ? result.radar.label : "Project type unknown"}</b>
            <span className={`pill ${result.radar?.alert === "High" ? "red" : result.radar?.alert === "Medium" ? "gold" : "green"}`}>
              {result.radar?.type ? `${result.radar.alert} omission risk · ${result.radar.items.filter((i) => !i.present).length} missing` : "Open radar"}
            </span>
            <i>What the client forgot to say</i>
          </button>
          <button className="feat" onClick={() => onNavigate("compare")}>
            <small>Scope-change watch</small>
            <b>{savedFor(source)?.change_demo?.result.verdict ?? "Compare a later message"}</b>
            <span className="pill gold">{savedFor(source)?.change_demo ? `${savedFor(source)!.change_demo!.result.counts.total} changes in demo` : "Before / after"}</span>
            <i>Budget, deadline and feature creep</i>
          </button>
          <button className="feat" onClick={() => onNavigate("compare")}>
            <small>Client confirmation link</small>
            <b>Private link, client answers</b>
            <span className="pill blue">7-day link</span>
            <i>Answers verified, brief updates</i>
          </button>
        </div>
      )}

      <div className="kpis" data-explain="dash-kpis">
        <div className="kpi Settled"><b>{stats.total}</b><span>Briefs checked</span><u style={{ width: `${Math.min(100, stats.total * 12)}%` }} /></div>
        <div className="kpi Low"><b>{stats.avgReady}%</b><span>Avg quote readiness</span><u style={{ width: `${stats.avgReady}%` }} /></div>
        <div className="kpi High"><b>{stats.blocked}</b><span>Do not quote blind</span><u style={{ width: `${stats.total ? (100 * stats.blocked) / stats.total : 0}%` }} /></div>
        <div className="kpi Medium"><b>{stats.openHigh}</b><span>Open high-risk gaps</span><u style={{ width: `${Math.min(100, stats.openHigh * 8)}%` }} /></div>
      </div>

      <section className="panel dash-quick" data-explain="dash-quick">
        <div className="row between">
          <h3>Quick brief checker</h3>
          <small>Paste any client message or load a saved demo brief directly into the workspace</small>
        </div>
        <form className="dash-form" onSubmit={submitQuick}>
          <input
            aria-label="Quick client request to analyse"
            maxLength={5000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Paste a client brief (at least 10 characters) to check risks immediately…"
          />
          <button className="primary" type="submit" disabled={busy || draft.trim().length < 10}>
            {busy ? "Analysing…" : "Check brief"}
          </button>
        </form>
        <div className="row">
          <small>Instant demo samples:</small>
          {SAMPLES.map((s) => (
            <button key={s.name} type="button" className="ghost tight-btn" onClick={() => onLoadSample(s.text)}>
              {s.name}
            </button>
          ))}
        </div>
        {error && <p role="alert" className="alert">{error}</p>}
      </section>

      <div className="dash-grid">
        <section className="panel" data-explain="dash-readiness">
          <div className="row between">
            <h3>Active brief readiness</h3>
            {result && <em className={activeRisk}>{activeConfidence}</em>}
          </div>
          {!result ? (
            <div className="dash-empty">
              <p>No brief is active yet.</p>
              <small>Select a checked brief from your history or click one of the instant demo samples above to inspect its 10-category readiness grid and follow-up draft.</small>
            </div>
          ) : (
            <>
              <p className="dash-excerpt">“{source.length > 180 ? `${source.slice(0, 180)}…` : source}”</p>
              <div className="dash-meter-bar">
                <div className="bar"><i style={{ width: `${activeReady}%`, background: activeReady >= 85 ? "var(--ok)" : activeReady >= 50 ? "var(--warn)" : "var(--gap)" }} /></div>
                <strong>{activeReady}% ready</strong>
              </div>

              <div className="cat-tiles" aria-label="10-category brief readiness">
                {activeCategories.map((p) => {
                  const eff = resolved(p) ? "confirmed" : p.status;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`cat-tile ${eff}`}
                      onClick={() => {
                        onNavigate("evidence");
                        setTimeout(() => onFocusCard(p.id), 60);
                      }}
                    >
                      <div className="row between">
                        <b>{p.title}</b>
                        <span>{eff}</span>
                      </div>
                      <small>
                        {p.answer?.trim()
                          ? p.answer.trim()
                          : p.quotes.length > 0
                            ? `“${p.quotes[0]}”${p.quotes.length > 1 ? ` +${p.quotes.length - 1}` : ""}`
                            : p.asked
                              ? "Asked price, no budget"
                              : "To be confirmed"}
                      </small>
                    </button>
                  );
                })}
              </div>

              <div className="row">
                {hasWorlds && <button className="ghost" onClick={() => onNavigate("worlds")}>Two worlds</button>}
                <button className="ghost" onClick={() => onNavigate("compare")}>Client reply loop</button>
              </div>
            </>
          )}
        </section>

        <section className="panel" data-explain="dash-followup">
          <div className="row between">
            <h3>Client follow-up message</h3>
            {result && <button className="ghost tight-btn" onClick={copyFollowUp}>Copy message</button>}
          </div>
          {!result ? (
            <div className="dash-empty">
              <p>Draft waits for an analysed brief.</p>
              <small>BriefReady turns only the unresolved questions into a polite message ready to send to your client.</small>
            </div>
          ) : (
            <>
              <small role="status">{copiedReply || "Generated strictly from unsettled high-risk and kickoff questions"}</small>
              <pre className="dash-pre">{followUpText}</pre>
            </>
          )}

          <details className="dash-sys">
            <summary><h3>API &amp; rubric monitor</h3></summary>
            <div className="row between">
              <small>System status</small>
              <button className="ghost tight-btn" onClick={refreshSystem}>Refresh</button>
            </div>
            <div className="sys-grid">
              <div>
                <small>Backend API</small>
                <strong className={health?.ok ? "up" : healthError ? "down" : ""}>
                  {health?.ok ? `Online (v${health.version ?? "1.1"})` : healthError ? "Unreachable" : "Checking…"}
                </strong>
              </div>
              <div>
                <small>AI extraction</small>
                <strong>
                  {health ? (health.ai ? `Active · ${health.model ?? "gemini"}` : "Offline rules mode") : "—"}
                </strong>
              </div>
              <div>
                <small>Rubric rules</small>
                <strong>
                  {rub ? `${rub.categories.length} categories · ${rub.vague_term_count ?? 0} vague terms` : "—"}
                </strong>
              </div>
              <div>
                <small>Compound detectors</small>
                <strong>{rub?.compound_risk_rules ? `${rub.compound_risk_rules.length} active rules` : "—"}</strong>
              </div>
            </div>
          </details>
        </section>

        <section className="panel wide" data-explain="dash-history">
          <div className="row between">
            <div>
              <h3>Checked briefs history <span>({history.length})</span></h3>
              <small>Saved locally in your browser so you can compare and revisit client requests</small>
            </div>
            {history.length > 0 && (
              <button className="ghost tight-btn" onClick={onClearHistory}>Clear history</button>
            )}
          </div>

          <div className="row dash-filters">
            <input
              aria-label="Filter checked briefs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search checked briefs…"
            />
            <div className="row tight">
              {([
                ["all", "All"],
                ["blind", "Do not quote blind"],
                ["clarify", "Clarify first"],
                ["safe", "Safe to quote"],
              ] as const).map(([key, label]) => (
                <button key={key} className={`ghost ${filter === key ? "on" : ""}`} onClick={() => setFilter(key)}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="muted">{history.length ? "No checked briefs match your current filter." : "No briefs checked yet. Run a sample or paste a request above."}</p>
          ) : (
            <div className="history-list">
              {filtered.map((rec) => {
                const pts = rec.result.points;
                const ready = readinessOf(pts, rec.result.risk_profile);
                const conf = confidenceOf(rec.result, pts);
                const rsk = overallRiskOf(rec.result, pts);
                const isActive = rec.id === activeId;
                const openHigh = pts.filter((p) => !resolved(p) && p.risk === "High").length;
                const compoundCount = rec.result.risk_profile?.compound_risks?.length ?? 0;
                const modeLabel = rec.saved
                  ? "Saved sample"
                  : rec.result.mode === "ai"
                    ? `AI · ${rec.result.api_meta?.model ?? "gemini"}`
                    : "Rules fallback";
                return (
                  <article key={rec.id} className={`history-item ${isActive ? "active" : ""}`}>
                    <div className="history-main">
                      <div className="row between">
                        <div className="row tight">
                          <em className={rsk}>{conf}</em>
                          <span className="factor">{modeLabel}</span>
                          {compoundCount > 0 && <span className="factor">{compoundCount} alert{compoundCount > 1 ? "s" : ""}</span>}
                        </div>
                        <small>{formatTime(rec.updatedAt)}</small>
                      </div>
                      <p className="history-text">{rec.source}</p>
                      <div className="history-meta">
                        <span>Readiness: <b>{ready}%</b></span>
                        <span>High-risk open: <b>{openHigh}</b></span>
                        <span>Confirmed: <b>{pts.filter(resolved).length}/{pts.length}</b></span>
                      </div>
                    </div>
                    <div className="history-actions">
                      <button className="primary tight-btn" onClick={() => onSelectRecord(rec, "dashboard")}>Open</button>
                      <button className="ghost tight-btn" onClick={() => onSelectRecord(rec, "compare")}>Reply</button>
                      <button className="ghost tight-btn" aria-label="Delete brief from history" onClick={() => onDeleteRecord(rec.id)}>Delete</button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
