import { useState } from "react";
import { Result, verifyQuote } from "./model";

export default function Proof({ source, discarded }: { source: string; discarded: Result["discarded"] }) {
  const [quote, setQuote] = useState("");
  const [verdict, setVerdict] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function check(q: string) {
    setBusy(true);
    setVerdict(null); // never leave the last answer up while the next quote is being checked
    try {
      const r = await verifyQuote(source, q);
      setVerdict(r.found ? { ok: true, text: `Verified: “${r.match}” is in the request.` }
        : { ok: false, text: "Rejected: those words are not in the request." });
    } catch { setVerdict({ ok: false, text: "Could not run the check. Try again shortly." }); }
    finally { setBusy(false); }
  }
  const test = (e: React.FormEvent) => { e.preventDefault(); check(quote); };
  const preset = (q: string) => { setQuote(q); check(q); };
  const real = source.trim().split(/\s+/).slice(0, 5).join(" ");

  return (
    <div className="panel proof">
      <h2>Proof, not promises</h2>
      <small>Try to fool the checker: type something the client never said.</small>
      <form className="row" onSubmit={test}>
        <input aria-label="Quote to verify" maxLength={300} value={quote} placeholder="e.g. online payments"
          onChange={(e) => { setQuote(e.target.value); setVerdict(null); }} />
        <button disabled={busy || !quote.trim()}>{busy ? "Checking…" : "Verify quote"}</button>
      </form>
      <div className="row tight presets">
        <button type="button" className="ghost" data-act="fake-claim" onClick={() => preset("Includes online payment gateway")}>Try a claim the client never made</button>
        <button type="button" className="ghost" data-act="real-quote" onClick={() => preset(real)}>Try a real quote</button>
      </div>
      {verdict && <p role="status" className={`verdict ${verdict.ok ? "ok" : "no"}`}>{verdict.text}</p>}
      {discarded.length === 0
        ? <small>No AI suggestions were discarded in this analysis.</small>
        : <><h3>Discarded AI suggestions ({discarded.length})</h3>
            <ul>{discarded.map((d, i) => <li key={i}><s>{d.quote}</s> · {d.reason}</li>)}</ul></>}
    </div>
  );
}
