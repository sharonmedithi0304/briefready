import { useEffect, useMemo, useState } from "react";
import { list, report } from "./robot/explain";
import Versions from "./Versions";
import Share from "./Share";
import { analyze, Point, readinessOf, replyFor, resolved, Result, reviewRisk, savedFor, Status } from "./model";

const RANK: Record<Status, number> = { missing: 0, unclear: 1, confirmed: 2 };
const JOIN = "\n\nClient reply: ";
const GENERIC_REPLY = "Thanks! Budget is Rs. 40000 and we need it live by 15 January 2027. Five pages: Home, Menu, Gallery, About, Contact. We will send all photos by Friday.";

/** One state per category: the worst unresolved point, or confirmed when everything is settled. */
function stateOf(points: Point[], category: string): { state: Status; quotes: string[] } {
  const items = points.filter((p) => p.category === category);
  const open = items.filter((p) => !resolved(p));
  if (open.length) {
    const worst = open.reduce((a, b) => (RANK[a.status] <= RANK[b.status] ? a : b));
    return { state: worst.status, quotes: worst.quotes };
  }
  return { state: "confirmed", quotes: [...new Set(items.flatMap((p) => (p.answer?.trim() ? [p.answer.trim()] : p.quotes)))] };
}

export default function Compare({ source, points, result, adopt, saved }: {
  source: string; points: Point[]; result: Result; adopt: (next: Result, text: string) => void; saved: boolean;
}) {
  const [reply, setReply] = useState(() => replyFor(source));
  const [after, setAfter] = useState<{ result: Result; reply: string; points: Point[]; ready: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "resolved" | "worse">("all");

  async function run() {
    setBusy(true); setError("");
    try {
      const hit = savedFor(source);
      const same = hit && reply.trim() === replyFor(source);
      if (same) await new Promise((r) => setTimeout(r, 200));
      const found = same ? hit.after : await analyze(`${source}${JOIN}${reply.trim()}`);
      // A confirmed point quoted from the client's reply means the client answered that category.
      const start = Array.from(source + JOIN).length;
      const HEDGE = /\b(maybe|not sure|tbd|depends|decide later|will tell|not decided|don't know|dont know|pata nahi)\b/i;
      const answered = new Map(found.points.filter((p) => p.status === "confirmed" && p.spans.some(([s]) => s >= start) && !p.quotes.some((q) => HEDGE.test(q))).map((p) => [p.category, p.quotes.join(" · ")]));
      let didAdjust = false;
      const adjusted = found.points.map((p) => {
        if (p.status !== "confirmed" && answered.has(p.category) && !p.answer) {
          didAdjust = true;
          return { ...p, answer: answered.get(p.category) };
        }
        return p;
      });
      let ready = readinessOf(adjusted, didAdjust ? undefined : found.risk_profile);
      if (didAdjust) {
        try { ready = (await reviewRisk(adjusted, `${source}${JOIN}${reply.trim()}`)).risk_profile.readiness_score; } catch { /* keep the local estimate */ }
      }
      setAfter({ result: found, reply: reply.trim(), points: adjusted, ready });
    }
        catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  const changes = useMemo(() => {
    if (!after) return [];
    const cats = [...new Set([...points, ...after.points].map((p) => p.category))];
    return cats.flatMap((category) => {
      const before = stateOf(points, category), now = stateOf(after.points, category);
      if (before.state === now.state) return [];
      const title = (after.points.find((p) => p.category === category) ?? points.find((p) => p.category === category))!.title;
      return [{ category, title, from: before.state, to: now.state, quotes: now.quotes, better: RANK[now.state] > RANK[before.state] }];
    });
  }, [after, points]);

  // Tell the companion what is really happening here.
  useEffect(() => {
    if (busy) return void report({ key: "cmp-changes", busy: true, lines: ["Re-checking the request with the client's reply."] });
    if (error) return void report({ key: "cmp-changes", failed: true, lines: ["The comparison didn't work.", error] });
    if (!after) return void report({ key: "cmp-changes" });
    const better = changes.filter((c) => c.better), worse = changes.filter((c) => !c.better);
    report({ key: "cmp-changes", lines: [
      `Comparison done. Readiness went from ${readinessOf(points, result.risk_profile)}% to ${after.ready}%.`,
      better.length ? `Resolved: ${list(better.map((c) => c.title))}.` : "The reply didn't resolve anything new.",
      ...(worse.length ? [`Newly flagged: ${list(worse.map((c) => c.title))}.`] : []),
    ] });
  }, [busy, after, error]);
  useEffect(() => () => void report({ key: "cmp-changes" }), []);

  const shown = changes.filter((c) => filter === "all" || (filter === "resolved" ? c.better : !c.better));
  const readyBefore = readinessOf(points, result.risk_profile);
  const readyAfter = after ? after.ready : readyBefore;
  const unchanged = after ? new Set(points.map((p) => p.category)).size - changes.length : 0;

  return (
    <div className="compare">
      <header><h1>Client <span>reply</span> loop</h1>
        <p className="quote-line">Paste the client’s answer. BriefReady re-checks the whole request and shows exactly what it settled and what it newly flagged.</p></header>

      <div className="cmp-grid">
        <section className="panel doc orig" data-explain="cmp-original">
          <div className="doc-head"><span className="pill blue">Original</span><b>Client request</b></div>
          <p className="source">{source}</p>
          <div className="ready-chip"><span>Readiness</span><b>{readyBefore}%</b></div>
        </section>

        <div className="swap" aria-hidden="true">⇄</div>
        <section className="panel doc rev" data-explain="cmp-reply">
          <div className="doc-head"><span className="pill gold">Revised</span><b>{after ? "With client reply" : "Client reply"}</b></div>
          {after ? (
            <>
              <p className="source">{source}<br /><br /><mark className="added">{after.reply}</mark></p>
              <div className="ready-chip"><span>Readiness</span><b>{readyAfter}%</b><em className={readyAfter >= readyBefore ? "up" : "down"}>{readyAfter >= readyBefore ? "▲ +" : "▼ "}{readyAfter - readyBefore}</em></div>
              <small>
                {saved && replyFor(source) === after.reply ? " · saved sample analysis" : after.result.api_meta && ` · ${after.result.api_meta.mode === "ai" ? "AI" : "Rules"} ${after.result.api_meta.latency_ms}ms`}</small>
              <div className="row">
                <button className="primary" onClick={() => adopt({ ...after.result, points: after.points }, `${source}${JOIN}${after.reply}`)}>Use revised request</button>
                <button className="ghost" onClick={() => setAfter(null)}>Edit reply</button>
              </div>
            </>
          ) : (
            <>
              <textarea rows={7} maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Paste what the client wrote back…" aria-label="Client reply" />
              <div className="row">
                <button className="ghost" onClick={() => setReply(replyFor(source) || GENERIC_REPLY)}>Use sample reply</button>
                <button className="primary" disabled={busy || reply.trim().length < 5} onClick={run}>{busy ? "Re-checking…" : "Compare"}</button>
              </div>
              {error && <p role="alert" className="alert">{error}</p>}
            </>
          )}
        </section>

        <aside className="panel changes" data-explain="cmp-changes">
          <h3>Changes overview</h3>
          <div className="chg-tiles">
            <div className="up"><b>{changes.filter((c) => c.better).length}</b>Resolved</div>
            <div className="down"><b>{changes.filter((c) => !c.better).length}</b>Newly flagged</div>
            <div><b>{after ? unchanged : 0}</b>Unchanged</div>
          </div>
          <div className="row tight">{(["all", "resolved", "worse"] as const).map((f) =>
            <button key={f} className={`ghost ${filter === f ? "on" : ""}`} onClick={() => setFilter(f)}>{f === "all" ? "All" : f === "resolved" ? "Resolved" : "Flagged"}</button>)}</div>
          {!after && <p className="muted">Run a comparison to see changes.</p>}
          {after && shown.length === 0 && <p className="muted">No changes in this filter.</p>}
          <ul>{shown.map((c) => (
            <li key={c.category} className={c.better ? "better" : "worse"}>
              <i>{c.better ? "✓" : "!"}</i>
              <div><b>{c.title}</b><span>{c.from} → {c.to}</span>{c.quotes.length > 0 && <q>{c.quotes.join(" · ")}</q>}</div>
            </li>))}
          </ul>
        </aside>
      </div>
      <Share source={source} points={points} radar={result.radar} onReply={setReply} />
      <Versions source={source} reply={reply} />
    </div>
  );
}
