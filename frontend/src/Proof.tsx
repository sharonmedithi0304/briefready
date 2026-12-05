import { useState } from "react";
import { Result, verifyQuote } from "./model";

export default function Proof({ source, discarded }: { source: string; discarded: Result["discarded"] }) {
  const [quote, setQuote] = useState("");
  const [verdict, setVerdict] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function test(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await verifyQuote(source, quote);
      setVerdict(r.found ? { ok: true, text: `Verified: “${r.match}” is in the request.` }
        : { ok: false, text: "Rejected: those words are not in the request." });
    } catch { setVerdict({ ok: false, text: "Could not run the check. Try again shortly." }); }
    finally { setBusy(false); }
  }

  return (
    <div className="panel proof">
      <h2>Proof, not promises</h2>
      <small>Try to fool the checker: type something the client never said.</small>
      <form className="row" onSubmit={test}>
        <input aria-label="Quote to verify" maxLength={300} value={quote} placeholder="e.g. online payments"
          onChange={(e) => { setQuote(e.target.value); setVerdict(null); }} />
        <button disabled={busy || !quote.trim()}>{busy ? "Checking…" : "Verify quote"}</button>
      </form>
      {verdict && <p role="status" className={`verdict ${verdict.ok ? "ok" : "no"}`}>{verdict.text}</p>}
      {discarded.length === 0
        ? <small>No AI suggestions were discarded in this analysis.</small>
        : <><h3>Discarded AI suggestions ({discarded.length})</h3>
            <ul>{discarded.map((d, i) => <li key={i}><s>{d.quote}</s> · {d.reason}</li>)}</ul></>}
    </div>
  );
}
