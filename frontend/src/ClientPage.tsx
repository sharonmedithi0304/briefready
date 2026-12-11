import { useEffect, useState } from "react";
import { ClientThread, getClientThread, sendAnswers } from "./model";

export default function ClientPage({ id }: { id: string }) {
  const [t, setT] = useState<ClientThread | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getClientThread(id).then((x) => { setT(x); setVals(Object.fromEntries(x.questions.map((q) => [q.id, x.answers[q.id]?.text ?? ""]))); })
      .catch((e) => setError(e instanceof Error ? e.message : "This link is not available."));
  }, [id]);

  async function send() {
    if (!t) return;
    setBusy(true); setError("");
    try { await sendAnswers(id, t.questions.map((q) => ({ qid: q.id, text: (vals[q.id] ?? "").trim() }))); setDone(true); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save your answers"); }
    finally { setBusy(false); }
  }

  return (
    <main className="client-page">
      <b className="brand">Brief<span>Ready</span></b>
      {!t && !error && <p className="muted">Loading… (the server may take a minute to wake up)</p>}
      {error && !t && <p role="alert" className="alert">{error}</p>}
      {t && (
        <>
          <h1>A few quick questions</h1>
          <p className="quote-line">Your freelancer needs these details before starting. Answer in your own words. If you are not sure, say so. That is fine.</p>
          {t.questions.map((q, i) => (
            <section key={q.id} className="panel">
              <label htmlFor={`q-${q.id}`}><small>Question {i + 1}</small><b>{q.question}</b></label>
              <textarea id={`q-${q.id}`} rows={3} maxLength={1000} value={vals[q.id] ?? ""} onChange={(e) => { setDone(false); setVals({ ...vals, [q.id]: e.target.value }); }} />
            </section>))}
          <div className="row"><button className="primary" disabled={busy} onClick={send}>{busy ? "Sending…" : "Send answers"}</button></div>
          {done && <p className="ok-note" role="status">Thank you. Your answers were saved. You can edit and send again until the link expires.</p>}
          {error && <p role="alert" className="alert">{error}</p>}
          <small>Your answers go only to the freelancer who sent this link. The link expires {new Date(t.expires_at * (t.expires_at < 1e12 ? 1000 : 1)).toLocaleDateString()}.</small>
        </>
      )}
    </main>
  );
}
