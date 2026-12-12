import { useId } from "react";

type RobotProps = {
  /** Rendered width in px; height follows the 4:5 artwork. */
  size?: number;
  className?: string;
  /** Accessible name. Leave empty to treat the robot as decorative (hidden from screen readers). */
  title?: string;
};

/**
 * BriefReady companion robot (phase 1: static appearance).
 * Pearl-white body, electric-blue shell parts, cyan digital face on a glossy visor.
 * Pure SVG with radial shading so it reads as 3D without a second WebGL context.
 * Phase 2+ can drive the parts through the data-part hooks (eyes, arm-l, arm-r, antenna-l, antenna-r).
 */
export default function Robot({ size = 96, className = "", title }: RobotProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = (n: string) => `${n}-${uid}`;
  const ref = (n: string) => `url(#${id(n)})`;
  return (
    <svg className={`br-robot ${className}`.trim()} width={size} height={Math.round(size * 1.25)} viewBox="0 0 200 250"
      role={title ? "img" : undefined} aria-label={title || undefined} aria-hidden={title ? undefined : true} focusable="false">
      {title && <title>{title}</title>}
      <defs>
        <radialGradient id={id("pearl")} cx="32%" cy="24%" r="85%">
          <stop offset="0" stopColor="#ffffff" /><stop offset=".55" stopColor="#eef3fb" /><stop offset="1" stopColor="#c3d0e6" />
        </radialGradient>
        <radialGradient id={id("blue")} cx="32%" cy="22%" r="90%">
          <stop offset="0" stopColor="#7fc4ff" /><stop offset=".5" stopColor="#2f7bff" /><stop offset="1" stopColor="#1239b8" />
        </radialGradient>
        <linearGradient id={id("visor")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#14214f" /><stop offset="1" stopColor="#050816" />
        </linearGradient>
        <radialGradient id={id("bulb")} cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#e6fbff" /><stop offset=".45" stopColor="#35e3ff" /><stop offset="1" stopColor="#1590ff" />
        </radialGradient>
        <filter id={id("glow")} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.6" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      <ellipse cx="100" cy="240" rx="54" ry="7" fill="#000" opacity=".22" />

      {/* antennae */}
      <g data-part="antenna-l"><path d="M62 54 Q50 40 46 24" stroke="#bcc8dc" strokeWidth="4" fill="none" strokeLinecap="round" /><circle cx="45" cy="19" r="8" fill={ref("bulb")} filter={`url(#${id("glow")})`} /></g>
      <g data-part="antenna-r"><path d="M138 54 Q150 40 154 24" stroke="#bcc8dc" strokeWidth="4" fill="none" strokeLinecap="round" /><circle cx="155" cy="19" r="8" fill={ref("bulb")} filter={`url(#${id("glow")})`} /></g>

      {/* ear cups */}
      <ellipse cx="34" cy="100" rx="14" ry="26" fill={ref("blue")} />
      <ellipse cx="30" cy="100" rx="5" ry="15" fill="#35e3ff" opacity=".55" />
      <ellipse cx="166" cy="100" rx="14" ry="26" fill={ref("blue")} />
      <ellipse cx="170" cy="100" rx="5" ry="15" fill="#35e3ff" opacity=".55" />

      {/* feet */}
      <ellipse cx="78" cy="232" rx="20" ry="9" fill={ref("blue")} />
      <ellipse cx="122" cy="232" rx="20" ry="9" fill={ref("blue")} />

      {/* body: blue shoulders, pearl belly */}
      <path d="M62 148 Q100 138 138 148 Q158 176 150 206 Q142 232 100 232 Q58 232 50 206 Q42 176 62 148Z" fill={ref("pearl")} />
      <path d="M62 148 Q100 138 138 148 Q148 162 146 178 Q100 192 54 178 Q52 162 62 148Z" fill={ref("blue")} />
      <circle cx="100" cy="208" r="6" fill="#35e3ff" filter={`url(#${id("glow")})`} />
      <ellipse cx="76" cy="206" rx="12" ry="6" transform="rotate(-24 76 206)" fill="#fff" opacity=".55" />

      {/* arms and hands */}
      <g data-part="arm-l"><ellipse cx="46" cy="184" rx="10" ry="21" transform="rotate(16 46 184)" fill={ref("blue")} /><circle cx="41" cy="205" r="10" fill={ref("pearl")} /></g>
      <g data-part="arm-r"><ellipse cx="154" cy="184" rx="10" ry="21" transform="rotate(-16 154 184)" fill={ref("blue")} /><circle cx="159" cy="205" r="10" fill={ref("pearl")} /></g>

      {/* neck + head */}
      <ellipse cx="100" cy="148" rx="22" ry="7" fill="#1a49d4" />
      <rect x="40" y="42" width="120" height="108" rx="50" fill={ref("pearl")} />
      <ellipse cx="74" cy="56" rx="24" ry="8" transform="rotate(-18 74 56)" fill="#fff" opacity=".7" />

      {/* visor with digital face */}
      <rect x="52" y="60" width="96" height="72" rx="34" fill={ref("visor")} stroke="#2f7bff" strokeWidth="2" />
      <g data-part="eyes" filter={`url(#${id("glow")})`} stroke="#35e3ff" strokeLinecap="round" fill="none">
        <path d="M70 98 Q80 82 90 98" strokeWidth="7" />
        <path d="M110 98 Q120 82 130 98" strokeWidth="7" />
        <path d="M91 111 Q100 120 109 111" strokeWidth="4.5" />
      </g>
      <path d="M62 72 Q80 64 98 66" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity=".22" />
    </svg>
  );
}
