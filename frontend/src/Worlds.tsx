import { useState } from "react";
import { Kind, LAYOUTS, Look, PALETTES, paletteFor, Scene, worlds } from "./forks";
import { Point, resolved } from "./model";

function Site({ look, stated, lay, scene }: { look: Look; stated: Point[]; lay: number; scene: Scene }) {
  const isBold = look.theme !== "plain";
  const mediaText = look.media === "empty" ? scene.emptyMediaLabel : isBold ? scene.mediaLabel : "";
  return (
    <div className={`site lay-${lay} scene-${scene.id} ${look.theme ?? "neutral"}`}>
      <div className="site-bar"><i /><i /><i /><span>{look.timeline ?? "Timeline: as answered or stated"}</span></div>
      <div className="site-nav">
        <span className="site-brand"><b>{scene.brand}</b>{isBold && <em className="scene-badge">{scene.badge}</em>}</span>
        <ul>{(look.pages ?? scene.pages).map((p) => <li key={p}>{p}</li>)}</ul>
      </div>
      <div className="site-hero">
        <div>
          <h4>{isBold ? scene.headline : scene.plainHeadline}</h4>
          {isBold ? <small className="site-sub">{scene.subline}</small> : <><p /><p /></>}
          <span className="site-button">{look.action ?? scene.defaultAction}</span>
        </div>
        <div className={`site-photo ${look.media === "empty" ? "empty" : ""}`}>{mediaText}</div>
      </div>
      <div className="site-cards">
        {scene.cards.map((title) => (
          <div key={title}>
            <div className="site-photo" />
            {isBold ? <strong>{title}</strong> : <><p /><p /></>}
          </div>
        ))}
      </div>
      <div className="site-chips">
        {(look.extras ?? []).map((x) => <span key={x}>{x}</span>)}
        {stated.flatMap((p) => p.quotes.map((q) => <span key={p.id + q} className="stated">Stated: “{q}”</span>))}
      </div>
    </div>
  );
}

function AppScreen({ look, stated, lay, scene }: { look: Look; stated: Point[]; lay: number; scene: Scene }) {
  const empty = look.media === "empty";
  const isBold = look.theme !== "plain";
  return (
    <div className={`site app lay-${lay} scene-${scene.id} ${look.theme ?? "neutral"}`}>
      <div className="site-bar"><i /><i /><i /><span>{look.timeline ?? "Timeline: as answered or stated"}</span></div>
      <div className="app-body">
        <aside><b>{scene.brand}</b>{(look.pages ?? scene.pages).map((p) => <span key={p}>{p}</span>)}</aside>
        <div className="app-main">
          <div className="app-top">
            <div>
              <strong>{isBold ? scene.headline : scene.plainHeadline}</strong>
              {isBold && <small className="site-sub">{scene.subline}</small>}
            </div>
            <span className="site-button">{look.action ?? scene.defaultAction}</span>
          </div>
          <div className="app-tiles">
            {scene.cards.map((label, i) => (
              <div key={label}>{isBold ? label : `Metric ${i + 1}`}</div>
            ))}
          </div>
          <div className={`app-chart ${empty ? "empty" : ""}`}>{empty ? scene.emptyMediaLabel : [55, 80, 40, 95, 65, 75, 50].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div>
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
  const [pal, setPal] = useState(() => paletteFor(source));
  const { a, b, forks, scene } = worlds(points, kind, source);
  const [lay, setLay] = useState(() => scene.defaultLay);
  const [open, setOpen] = useState(false);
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

      <div className="tools" role="group" aria-label="Demo styling">
        <div className="pop">
          <button className="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
            <i className="dot" style={{ background: `linear-gradient(135deg,${PALETTES[pal].g2} 50%,${PALETTES[pal].ac} 50%)` }} /> Colour ▾
          </button>
          {open && <div className="pop-menu" role="menu">
            {PALETTES.map((p, i) => <button key={p.name} role="menuitemradio" aria-checked={i === pal} className={i === pal ? "on" : ""} onClick={() => { setPal(i); setOpen(false); }}>
              <i className="dot" style={{ background: `linear-gradient(135deg,${p.g1},${p.g3} 50%,${p.ac} 50%)` }} />{p.name}</button>)}
          </div>}
        </div>
        <span>Layout</span>
        {LAYOUTS.map((l, i) => <button key={l} className={`ghost ${i === lay ? "on" : ""}`} aria-pressed={i === lay} onClick={() => setLay(i)}>{l}</button>)}
      </div>
      <div className={`stage2 ${merged ? "merged" : ""}`} style={{ "--split": `${merged ? 100 : split}%`, "--g1": PALETTES[pal].g1, "--g2": PALETTES[pal].g2, "--g3": PALETTES[pal].g3, "--ac": PALETTES[pal].ac, "--ink": PALETTES[pal].ink, "--fg": PALETTES[pal].fg } as React.CSSProperties}>
        <div className="world under"><View look={b} stated={stated} lay={lay} scene={scene} />{!merged && <span className="tag right"><em>▣</em> You may build</span>}</div>
        <div className="world over"><View look={a} stated={stated} lay={lay} scene={scene} />{!merged && <span className="tag left"><em>◐</em> The client may picture</span>}</div>
        {!merged && <>
          <div className="divider" aria-hidden="true">⇆</div>
          <input type="range" min={0} max={100} value={split} aria-label="Compare the two interpretations" onChange={(e) => setSplit(+e.target.value)} />
        </>}
      </div>
      <small className="disclaimer">Illustrative possibilities, not requirements. Nothing enters the brief until you choose it.</small>

      <ol className="trail">{forks.map((f, i) => <li key={`${f.fork.category}-${i}`} className={f.done ? "done" : f === next ? "now" : ""}>
        {f.done
          ? <button title="Reopen this fork" onClick={() => update(f.point.id, { answer: undefined })}>✓ {f.fork.ask}</button>
          : f.fork.ask}
      </li>)}</ol>

      {next ? (
        <div className="fork" key={next.fork.ask}>
          <small>Fork {done + 1} of {forks.length} · {next.fork.requireAnswer
            ? `${scene.badge.replace(/^[^\w\s]+\s*/, "")} decision`
            : next.point.quotes.length && next.point.status !== "missing"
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
          <div className="row"><button className="primary" onClick={() => print()}>Export PDF</button><button onClick={evidence}>Review evidence and open items</button></div>
        </div>
      )}
    </div>
  );
}
