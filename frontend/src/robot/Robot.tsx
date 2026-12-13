import { useEffect, useRef, useState } from "react";
import type { RobotState } from "./states";
import "./robot.css";

/** Flat drawing shown while the 3D code loads, and kept if WebGL is unavailable. */
function FlatRobot() {
  return (
    <svg viewBox="0 0 110 100" aria-hidden="true">
      <line x1="55" y1="6" x2="55" y2="17" stroke="#9aa4b8" strokeWidth="2.2" /><circle cx="55" cy="5" r="3.2" fill="#43e6a0" />
      <rect x="30" y="16" width="50" height="26" rx="10" fill="#23455a" stroke="#4d7f9c" strokeWidth="1.5" />
      <circle cx="44" cy="29" r="8" fill="#04060a" /><circle cx="66" cy="29" r="8" fill="#04060a" /><circle cx="44" cy="29" r="5.4" fill="#43e6a0" /><circle cx="66" cy="29" r="5.4" fill="#43e6a0" />
      <rect x="26" y="44" width="58" height="28" rx="10" fill="#2c5570" stroke="#4d7f9c" strokeWidth="1.5" />
      <rect x="40" y="52" width="30" height="11" rx="3" fill="#06090f" /><rect x="46" y="55" width="18" height="5" fill="#43e6a0" />
      <rect x="16" y="74" width="78" height="18" rx="9" fill="#10131b" stroke="#2f3646" strokeWidth="1.5" />
    </svg>
  );
}

/** Reusable companion robot. It fills its parent box and cross-fades whenever `state` changes. */
export default function Robot({ state = "idle" }: { state?: RobotState }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const scene = useRef<{ setState: (s: RobotState) => void; dispose: () => void }>();

  useEffect(() => {
    let stopped = false;
    import("./scene")
      .then(({ mountRobot }) => {
        if (stopped || !canvas.current) return;
        scene.current = mountRobot(canvas.current);
        setReady(true);
      })
      .catch(() => { /* no WebGL or chunk failed: keep the flat drawing */ });
    return () => { stopped = true; scene.current?.dispose(); scene.current = undefined; };
  }, []);

  useEffect(() => { scene.current?.setState(state); }, [state, ready]);

  return (
    <div className="robot" role="img" aria-label={`BriefReady robot companion, ${state}`}>
      {!ready && <FlatRobot />}
      <canvas ref={canvas} aria-hidden="true" />
    </div>
  );
}
