import { useEffect, useState } from "react";
import { fetchRadar, Radar as RadarData } from "./model";

const ORDER = { High: 0, Medium: 1, Low: 2 } as const;

export default function Radar({ source, radar }: { source: string; radar?: RadarData }) {
  const [data, setData] = useState<RadarData | undefined>(radar);
  const [error, setError] = useState("");
  useEffect(() => {
    setData(radar);
    if (radar) return;
    let live = true;
    fetchRadar(source).then((r) => live && setData(r)).catch((e) => live && setError(e instanceof Error ? e.message : "Radar unavailable"));
    return () => { live = false; };
  }, [source, radar]);

  if (error) return <div className="radar"><p role="alert" className="alert">{error}</p></div>;
  if (!data) return <div className="radar"><p className="muted">Scanning the request…</p></div>;
  const missing = data.items.filter((i) => !i.present).sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  const covered = data.items.filter((i) => i.present);

  return (
    <div className="radar">
      <header>
        <h1>Omission <span>radar</span></h1>
        <p className="quote-line">Finds what the client forgot to say, not just what they said vaguely. The request is checked against the checklist for its project type.</p>
      </header>

      <section className="panel radar-top" data-explain="radar-type">
        <div>
          <small>Detected project type</small>
          <h2>{data.label}</h2>
          {data.type && <small>Confidence: {data.confidence}</small>}
        </div>
        <div className={`radar-alert ${data.alert}`}>
          <small>Omission risk</small>
          <b>{data.alert}</b>
          {data.type && <span>{missing.length} of {data.items.length} checks missing</span>}
        </div>
      </section>
      {!data.type && <p className="alert">{data.note ?? "Could not tell what kind of project this is. Ask the client first."}</p>}

      {data.type && (
        <div className="radar-cols">
          <section className="panel" data-explain="radar-missing">
            <h3>Not mentioned by the client <em className="count">{missing.length}</em></h3>
            {missing.length === 0 && <p className="muted">Everything on the checklist is covered.</p>}
            <ul className="radar-list">
              {missing.map((i) => (
                <li key={i.id} className={`miss ${i.severity}`}>
                  <div className="row tight"><b>{i.label}</b><span className={`pill ${i.severity === "High" ? "red" : i.severity === "Medium" ? "gold" : "blue"}`}>{i.severity}</span></div>
                  <span>{i.question}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel" data-explain="radar-covered">
            <h3>Covered, with the client's own words <em className="count">{covered.length}</em></h3>
            {covered.length === 0 && <p className="muted">The request covers none of the checks yet.</p>}
            <ul className="radar-list">
              {covered.map((i) => (
                <li key={i.id} className="have">
                  <div className="row tight"><b>{i.label}</b><span className="pill green">Covered</span></div>
                  <q>{i.evidence}</q>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      <p className="muted radar-note">Checks are deterministic and quote the client's text exactly. A covered item only means the client mentioned it, not that it is fully defined.</p>
    </div>
  );
}
