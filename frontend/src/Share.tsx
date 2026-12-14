import { useEffect, useState } from "react";
import { AnswerState, clientQuestions, createThread, getOwnerThread, OwnerThread, Point, Radar, warmupServer } from "./model";

interface Saved { id: string; key: string; durable: boolean }
const KEY = "br-thread:";
const read = (s: string): Saved | null => { try { return JSON.parse(localStorage.getItem(KEY + s.slice(0, 80)) ?? "null"); } catch { return null; } };
const write = (s: string, v: Saved) => { try { localStorage.setItem(KEY + s.slice(0, 80), JSON.stringify(v)); } catch { /* ignore */ } };
const LABEL: Record<AnswerState, string> = { answered: "Answered", hedged: "Unsure", open: "Open" };

export default function Share({ source, points, radar, onReply }: { source: string; points: Point[]; radar?: Radar; onReply: (text: string) => void }) {
  const [saved, setSaved] = useState<Saved | null>(() => read(source));
  const [owner, setOwner] = useState<OwnerThread | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const url = saved ? `${location.origin}/?c=${saved.id}` : "";
  useEffect(() => { warmupServer(); }, []);

  async function create() {
    setBusy(true); setError("");
    try {
      const qs = clientQuestions(points, radar);
      if (!qs.length) throw new Error("Nothing to ask: every point is already settled.");
      const t = await createThread(source.slice(0, 60), source, qs);
      const s = { id: t.id, key: t.owner_key, durable: t.durable };
      write(source, s); setSaved(s);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create the link"); }
    finally { setBusy(false); }
  }
  async function check() {
    if (!saved) return;
    setBusy(true); setError("");
    try { const o = await getOwnerThread(saved.id, saved.key); setOwner(o); if (o.reply_text) onReply(o.reply_text); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load replies"); }
    finally { setBusy(false); }
  }
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ } };

  return (
    <section className="panel share">
      <h3>Client confirmation link</h3>
      <p className="muted">Send the client a private link. They answer the ranked questions in their own words, and you see what is answered and what is still open.</p>
      {!saved ? (
        <div className="row"><button className="primary" data-act="create-link" disabled={busy} onClick={create}>{busy ? "Creating…" : "Create client link"}</button></div>
      ) : (
        <>
          <div className="linkbox"><input readOnly value={url} aria-label="Client link" onFocus={(e) => e.currentTarget.select()} /><button className="ghost" onClick={copy}>{copied ? "Copied" : "Copy"}</button></div>
          <small>The link expires in 7 days. Only you can see the replies, from this browser.</small>
          {!saved.durable && <p className="alert">Storage on this server is temporary. The link can stop working if the server restarts.</p>}
          <div className="row"><button className="primary" disabled={busy} onClick={check}>{busy ? "Checking…" : "Check replies"}</button></div>
        </>
      )}
      {error && <p role="alert" className="alert">{error}</p>}
      {owner && (
        <div className="owner">
          <div className="chg-tiles">
            <div className="up"><b>{owner.counts.answered}</b>Answered</div>
            <div className="down"><b>{owner.counts.hedged}</b>Unsure</div>
            <div><b>{owner.counts.open}</b>Open</div>
          </div>
          <ul className="chg-list">{owner.questions.map((q) => (
            <li key={q.id} className={owner.state[q.id] === "answered" ? "better" : ""}>
              <div className="row tight"><b>{q.question}</b><span className={`pill ${owner.state[q.id] === "answered" ? "green" : owner.state[q.id] === "hedged" ? "gold" : "blue"}`}>{LABEL[owner.state[q.id] ?? "open"]}</span></div>
            </li>))}</ul>
          {owner.reply_text && <p className="muted">Replies were placed in the reply box above. Press Compare to update readiness.</p>}
        </div>
      )}
    </section>
  );
}
