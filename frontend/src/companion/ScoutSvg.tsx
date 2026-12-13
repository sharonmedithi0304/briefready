import type { Anim } from "./scripts";

/** The same Scout, drawn in SVG: used on the Station rail and as the no-WebGL fallback. */
export default function ScoutSvg({ anim = "idle", speaking = false }: { anim?: Anim; speaking?: boolean }) {
  const happy = anim === "happy" || anim === "celebrating" || anim === "greeting";
  const sad = anim === "error" || anim === "confused";
  const eye = anim === "error" ? "#ffc24b" : "#8f9be6";
  return (
    <svg viewBox="0 0 110 96" width="100%" height="100%" className={`scout-svg a-${anim} ${speaking ? "talk" : ""}`} aria-hidden="true">
      <g className="rb-body">
        <line x1="55" y1="5" x2="55" y2="14" stroke="#f1f3f9" strokeWidth="2.2" strokeLinecap="round" /><circle className="rb-tip" cx="55" cy="4.5" r="3.6" fill="#8f9be6" />
        <rect x="21" y="20" width="5.5" height="15" rx="2.7" fill="#8f9be6" /><rect x="83.5" y="20" width="5.5" height="15" rx="2.7" fill="#8f9be6" />
        <rect x="24" y="12" width="62" height="38" rx="17" fill="#f8f9fc" stroke="#d9deec" strokeWidth="1" />
        <rect x="29.5" y="17" width="51" height="28" rx="11" fill="#030305" />
        {happy
          ? <><path d="M40 31 q6 -9 12 0" stroke="#8f9be6" strokeWidth="3.6" fill="none" strokeLinecap="round" /><path d="M58 31 q6 -9 12 0" stroke="#8f9be6" strokeWidth="3.6" fill="none" strokeLinecap="round" /></>
          : <><ellipse className="rb-eye" cx="45" cy="30" rx="5.6" ry="7" fill={eye} /><ellipse className="rb-eye" cx="65" cy="30" rx="5.6" ry="7" fill={eye} />
            <circle cx="43.3" cy="27" r="1.9" fill="#fff" /><circle cx="63.3" cy="27" r="1.9" fill="#fff" /></>}
        {speaking ? <ellipse cx="55" cy="40" rx="3.4" ry="2.4" fill={eye} /> : <path d={sad ? "M50 41 q5 -3 10 0" : "M50 39 q5 3.6 10 0"} stroke={eye} strokeWidth="2.2" fill="none" strokeLinecap="round" />}
        <ellipse cx="55" cy="51" rx="12" ry="2.8" fill="#8f9be6" />
        <circle cx="55" cy="66" r="17" fill="#f8f9fc" stroke="#d9deec" strokeWidth="1" />
        <circle cx="55" cy="64" r="6.2" fill="none" stroke="#8f9be6" strokeWidth="2.3" /><circle cx="55" cy="64" r="2.7" fill="#8f9be6" />
        <path className="sb-l" d="M39.5 58 L30 70" stroke="#f8f9fc" strokeWidth="6.5" strokeLinecap="round" /><circle cx="39.5" cy="58" r="4.4" fill="#8f9be6" /><circle cx="28.5" cy="72" r="4.8" fill="#f8f9fc" stroke="#d9deec" strokeWidth=".8" />
        <path className="sb-r" d="M70.5 58 L80 70" stroke="#f8f9fc" strokeWidth="6.5" strokeLinecap="round" /><circle cx="70.5" cy="58" r="4.4" fill="#8f9be6" /><circle cx="81.5" cy="72" r="4.8" fill="#f8f9fc" stroke="#d9deec" strokeWidth=".8" />
      </g>
      <ellipse cx="55" cy="90" rx="18" ry="3.4" fill="none" stroke="#8f9be6" strokeWidth="2.6" />
    </svg>
  );
}
