import { useEffect, useState } from "react";
import { list, report } from "./robot/explain";
import { Changes, compareVersions, demoChangeFor } from "./model";

interface Version { label: string; text: string }
const KEY = "br-versions:";
const load = (source: string): Version[] => {
  try { const v = JSON.parse(localStorage.getItem(KEY + source.slice(0, 80)) ?? "null"); if (Array.isArray(v) && v.length) return v; } catch { /* storage unavailable */ }
  return [{ label: "v1 · Original request", text: source }];
};
const save = (source: string, v: Version[]) => { try { localStorage.setItem(KEY + source.slice(0, 80), JSON.stringify(v)); } catch { /* ignore */ } };

export default function Versions({ source, reply }: { source: string; reply: string }) {
  const [versions, setVersions] = useState<Version[]>(() => load(source));
  const [msg, setMsg] = useState(() => demoChangeFor(source));
  const [out, setOut] = useState<Changes | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (busy) return void report({ key: "versions", busy: true, lines: ["Comparing the new message with the latest version."] });
    if (error) return void report({ key: "versions", failed: true, lines: ["That check didn't work.", error] });
    if (!out) return void report({ key: "versions" });
    report({ key: "versions", lines: [
      `Check finished: ${out.verdict}.`,
      out.changes.length ? `What moved: ${list(out.changes.map((c) => c.title))}.` : "No budget, deadline, size or feature change was found.",
      ...(out.warning ? [out.warning] : []),
    ] });
  }, [busy, out, error]);
  useEffect(() => () => void report({ key: "versions" }), []);

  const latest = versions[versions.length - 1];
  const addReply = () => {
    if (reply.trim().length < 5 || versions.some((v) => v.text.endsWith(reply.trim()))) return;
    const next = [...versions, { label: `v${versions.length + 1} · With client reply`, text: `${latest.text}\n\nClient reply: ${reply.trim()}` }];
    setVersions(next); save(source, next);
  };

  async function run() {
    setBusy(true); setError("");
    try {
      const res = await compareVersions(latest.text, msg.trim());
      setOut(res);
      const next = [...versions, { label: `v${versions.length + 1} · Client change`, text: `${latest.text}\n\nClient change: ${msg.trim()}` }];
      setVersions(next); save(source, next);
    } catch (e) { setError(e instanceof Error ? e.message : "Comparison failed"); }
    finally { setBusy(false); }
  }
  const reset = () => { const v = [{ label: "v1 · Original request", text: source }]; setVersions(v); save(source, v); setOut(null); };

  return (
    <section className="panel versions" data-explain="versions">
      <h3>Version history &amp; scope changes</h3>
      <p className="muted">When the client changes their mind later, BriefReady compares the new message with the latest version and flags what moved.</p>
      <ol className="vlist">{versions.map((v, i) => <li key={i} className={i === versions.length - 1 ? "now" : ""}>{v.label}</li>)}</ol>
      <div className="row tight">
        <button className="ghost" onClick={addReply} disabled={reply.trim().length < 5}>Save client reply as a version</button>
        <button className="ghost" onClick={reset}>Reset history</button>
      </div>
      <label className="muted" htmlFor="chg">New client message (budget, deadline or feature change)</label>
      <textarea id="chg" rows={3} maxLength={2000} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="e.g. Can we also add online payments? Budget stays the same, launch next week." />
      <div className="row">
        <button className="primary" disabled={busy || msg.trim().length < 5} onClick={run}>{busy ? "Comparing…" : "Check for changes"}</button>
      </div>
      {error && <p role="alert" className="alert">{error}</p>}
      {out && (
        <div className="chg-result">
          <div className={`verdict ${out.verdict === "Scope creep warning" ? "bad" : out.verdict === "Changes found" ? "mid" : "ok"}`}><b>{out.verdict}</b></div>
          {out.warning && <p className="alert">{out.warning}</p>}
          <ul className="chg-list">
            {out.changes.map((c, i) => (
              <li key={i} className={c.scope_risk ? "worse" : ""}>
                <div className="row tight"><b>{c.title}</b><em className={c.severity}>{c.severity}</em></div>
                <div className="ba"><span><small>Before</small>{c.before ? <q>{c.before}</q> : <i>not stated</i>}</span><span aria-hidden="true">→</span><span><small>After</small>{c.after ? <q>{c.after}</q> : <i>removed</i>}</span></div>
              </li>))}
          </ul>
          {out.changes.length === 0 && <p className="muted">No budget, deadline, size or feature change found.</p>}
        </div>
      )}
    </section>
  );
}
