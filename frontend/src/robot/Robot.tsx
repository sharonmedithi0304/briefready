import { useEffect, useRef, useState } from "react";
import type { RobotState } from "./states";
import "./robot.css";

/** Flat drawing shown while the 3D code loads, and kept if WebGL is unavailable. */
function FlatRobot() {
  return (
    <svg viewBox="0 0 100 110" aria-hidden="true">
      <circle cx="50" cy="7" r="4" fill="#35e6ff" />
      <path d="M50 10v8" stroke="#dfe2f0" strokeWidth="3" />
      <rect x="18" y="16" width="64" height="48" rx="22" fill="#f3f4fb" />
      <rect x="26" y="25" width="48" height="30" rx="13" fill="#050a18" />
      <rect x="33" y="31" width="11" height="17" rx="5.5" fill="#35e6ff" />
      <rect x="56" y="31" width="11" height="17" rx="5.5" fill="#35e6ff" />
      <ellipse cx="50" cy="80" rx="23" ry="21" fill="#f3f4fb" />
      <circle cx="50" cy="77" r="6" fill="#35e6ff" stroke="#2f6bff" strokeWidth="3" />
      <circle cx="21" cy="84" r="7" fill="#f3f4fb" />
      <circle cx="79" cy="84" r="7" fill="#f3f4fb" />
      <ellipse cx="50" cy="106" rx="16" ry="3" fill="none" stroke="#35e6ff" strokeWidth="2.5" />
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
