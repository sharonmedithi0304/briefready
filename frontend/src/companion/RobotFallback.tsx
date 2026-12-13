import type { Anim } from "./scripts";

/** Same character, drawn in SVG + CSS, for browsers without WebGL or if the 3D scene fails to load. */
export default function RobotFallback({ anim, speaking }: { anim: Anim; speaking: boolean }) {
  const happy = anim === "happy" || anim === "celebrating" || anim === "greeting";
  return (
    <div className={`pip-flat a-${anim} ${speaking ? "talk" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 200 220">
        <ellipse cx="100" cy="208" rx="44" ry="7" fill="#63e8ff" opacity=".25" />
        <g className="pf-arm l"><rect x="22" y="118" width="22" height="52" rx="11" fill="#f4f7fb" /></g>
        <g className="pf-arm r"><rect x="156" y="118" width="22" height="52" rx="11" fill="#f4f7fb" /></g>
        <ellipse cx="100" cy="150" rx="46" ry="48" fill="#f6f8fc" /><rect x="62" y="140" width="76" height="5" rx="2.5" fill="#63e8ff" />
        <g className="pf-head">
          <rect x="34" y="28" width="132" height="102" rx="46" fill="#f6f8fc" />
          <rect x="48" y="42" width="104" height="74" rx="30" fill="#0a1526" />
          {happy ? <><path d="M66 80 q12 -18 24 0" stroke="#63e8ff" strokeWidth="7" fill="none" strokeLinecap="round" /><path d="M110 80 q12 -18 24 0" stroke="#63e8ff" strokeWidth="7" fill="none" strokeLinecap="round" /></>
            : <><rect className="pf-eye" x="68" y="62" width="20" height="28" rx="10" fill={anim === "error" ? "#ffc24b" : "#63e8ff"} /><rect className="pf-eye" x="112" y="62" width="20" height="28" rx="10" fill={anim === "error" ? "#ffc24b" : "#63e8ff"} /></>}
          <path d={anim === "error" || anim === "confused" ? "M88 102 q12 -6 24 0" : "M88 100 q12 9 24 0"} stroke="#63e8ff" strokeWidth="4" fill="none" strokeLinecap="round" />
          <circle cx="100" cy="22" r="6" fill="#63e8ff" />
        </g>
        {anim === "reading" && <rect x="76" y="128" width="48" height="58" rx="4" fill="#fff" stroke="#63b7ff" />}
      </svg>
    </div>
  );
}
