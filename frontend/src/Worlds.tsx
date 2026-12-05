import { useState } from "react";
import { Kind, Look, worlds } from "./forks";
import { Point, resolved } from "./model";

function Site({ look, stated }: { look: Look; stated: Point[] }) {
  return (
    <div className={`site ${look.theme ?? "neutral"}`}>
      <div className="site-bar"><i /><i /><i /><span>{look.timeline ?? "Timeline: as answered or stated"}</span></div>
      <div className="site-nav"><b>Client’s business</b>
        <ul>{(look.pages ?? ["Pages as answered or stated"]).map((p) => <li key={p}>{p}</li>)}</ul></div>
      <div className="site-hero">
        <div><h4>Welcome to your new website</h4><p /><p /><span className="site-button">{look.action ?? "Main action"}</span></div>
        <div className="site-photo">{look.media === "empty" ? "Photos coming later" : ""}</div>
      </div>
      <div className="site-cards">{[0, 1, 2].map((i) => <div key={i}><div className="site-photo" /><p /><p /></div>)}</div>
      <div className="site-chips">
        {(look.extras ?? []).map((x) => <span key={x}>{x}</span>)}
        {stated.flatMap((p) => p.quotes.map((q) => <span key={p.id + q} className="stated">Stated: “{q}”</span>))}
      </div>
    </div>
  );
}

function AppScreen({ look, stated }: { look: Look; stated: Point[] }) {
  const empty = look.media === "empty";
  return (
    <div className={`site app ${look.theme ?? "neutral"}`}>
      <div className="site-bar"><i /><i /><i /><span>{look.timeline ?? "Timeline: as answered or stated"}</span></div>
      <div className="app-body">
        <aside><b>Client’s tool</b>{(look.pages ?? ["Screens as answered"]).map((p) => <span key={p}>{p}</span>)}</aside>
        <div className="app-main">
          <span className="site-button">{look.action ?? "Main action"}</span>
          <div className="app-tiles">{[0, 1, 2].map((i) => <div key={i} />)}</div>
          <div className={`app-chart ${empty ? "empty" : ""}`}>{empty ? "No data yet" : [55, 80, 40, 95, 65, 75, 50].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div>
          <div className="site-chips">
            {(look.extras ?? []).map((x) => <span key={x}>{x}</span>)}
            {stated.flatMap((p) => p.quotes.map((q) => <span key={p.id + q}>Stated: “{q}”</span>))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Worlds({ kind, source, points, update, evidence }: {
  kind: Kind; source: string; points: Point[]; update: (id: string, change: Partial<Point>) => void; evidence: () => void;
}) {
  const [split, setSplit] = useState(50);
  const [own, setOwn] = useState("");
  const { a, b, forks } = worlds(points, kind);
  const View = kind === "app" ? AppScreen : Site;
  const next = forks.find((f) => !f.done);
  const done = forks.filter((f) => f.done).length;
  const merged = !next;
  const stated = points.filter((p) => p.status === "confirmed" && ["scope", "features", "deadline"].includes(p.category));
  const others = points.filter((p) => !resolved(p) && !forks.some((f) => f.point.id === p.id)).length;
  const choose = (id: string, answer: string) => { update(id, { answer }); setOwn(""); setSplit(50); };

  return (
    <div className="worlds">
      <header>
        <h1>{merged ? <>These forks are <span>aligned.</span></> : <>Same words. <span>Two worlds.</span></>}</h1>
        <p className="quote-line">“{source}”</p>
      </header>

      <div className={`stage2 ${merged ? "merged" : ""}`} style={{ "--split": `${merged ? 100 : split}%` } as React.CSSProperties}>
        <div className="world under"><View look={b} stated={stated} /></div>
        <div className="world over"><View look={a} stated={stated} /></div>
        {!merged && <>
          <span className="tag left">The client may picture</span>
          <span className="tag right">You may build</span>
          <div className="divider" aria-hidden="true">⇆</div>
          <input type="range" min={0} max={100} value={split} aria-label="Compare the two interpretations" onChange={(e) => setSplit(+e.target.value)} />
        </>}
      </div>
      <small className="disclaimer">Illustrative possibilities, not requirements. Nothing enters the brief until you choose it.</small>

      <ol className="trail">{forks.map((f) => <li key={f.fork.category} className={f.done ? "done" : f === next ? "now" : ""}>
        {f.done
          ? <button title="Reopen this fork" onClick={() => update(f.point.id, { answer: undefined })}>✓ {f.fork.ask}</button>
          : f.fork.ask}
      </li>)}</ol>

      {next ? (
        <div className="fork" key={next.fork.category}>
          <small>Fork {done + 1} of {forks.length} · {next.point.quotes.length && next.point.status !== "missing"
            ? `caused by ${next.point.quotes.map((q) => `“${q}”`).join(", ")}` : "the request never says"}</small>
          <h2>{next.fork.ask}</h2>
          <div className="choices">{next.fork.options.map((o, i) =>
            <button key={o.label} onClick={() => choose(next.point.id, o.answer)}><b>{o.label}</b><span>{o.answer}</span><i>{i ? "Right world" : "Left world"}</i></button>)}</div>
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (own.trim()) choose(next.point.id, own.trim()); }}>
            <input aria-label="Client said something else" placeholder="Client said something else? Type it" maxLength={300} value={own} onChange={(e) => setOwn(e.target.value)} />
            <button disabled={!own.trim()}>Use this answer</button>
          </form>
        </div>
      ) : (
        <div className="fork aligned">
          <h2>One shared picture of these choices</h2>
          <p>{others ? `${others} other decision(s) are still open before this is a full scope.` : "No open decisions remain."} Choices still need the client’s sign-off.</p>
          <div className="row"><button className="primary" onClick={() => print()}>Scope PDF</button><button onClick={evidence}>Review evidence and open items</button></div>
        </div>
      )}
    </div>
  );
}
