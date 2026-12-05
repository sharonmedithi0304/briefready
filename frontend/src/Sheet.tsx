import { Point, resolved } from "./model";

/** Client-facing scope summary. Visible only when printing or saving as PDF. */
export default function Sheet({ points }: { points: Point[] }) {
  const settled = points.filter(resolved);
  const open = points.filter((p) => !resolved(p));
  return (
    <div className="sheet">
      <h1>Project scope summary</h1>
      <p>Draft for discussion · {new Date().toLocaleDateString("en-GB", { dateStyle: "long" })}</p>
      <h2>Agreed so far</h2>
      {settled.length === 0 ? <p>Nothing is settled yet.</p> : <table><tbody>{settled.map((p) =>
        <tr key={p.id}><th>{p.title}</th><td>{p.answer?.trim()
          ? <>{p.answer} <i>(added after the original request)</i></>
          : p.quotes.map((q) => `“${q}”`).join(", ")}</td></tr>)}</tbody></table>}
      <h2>To be confirmed</h2>
      {open.length === 0 ? <p>No open items.</p> : <table><tbody>{open.map((p) =>
        <tr key={p.id}><th>{p.title}</th><td>{p.question}</td></tr>)}</tbody></table>}
      <p className="sign">Client name and signature: ______________________ &nbsp; Date: __________</p>
    </div>
  );
}
