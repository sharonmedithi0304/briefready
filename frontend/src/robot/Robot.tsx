import { useEffect, useRef, useState } from "react";
import type { RobotState } from "./states";
import "./robot.css";

/** Flat drawing shown while the 3D code loads, and kept if WebGL is unavailable. */
function FlatRobot() {
  return (
    <svg viewBox="0 0 100 110" aria-hidden="true">
      <circle cx="50" cy="7" r="5" fill="#8f9ae3" /><path d="M50 11v8" stroke="#e9ebf4" strokeWidth="3" />
      <rect x="12" y="29" width="9" height="22" rx="4" fill="#6e78cc" /><rect x="79" y="29" width="9" height="22" rx="4" fill="#6e78cc" />
      <rect x="18" y="16" width="64" height="48" rx="22" fill="#eceef5" />
      <rect x="25" y="23" width="50" height="33" rx="14" fill="#050507" />
      <rect x="33" y="31" width="11" height="16" rx="5.5" fill="#8f9ae3" /><rect x="56" y="31" width="11" height="16" rx="5.5" fill="#8f9ae3" />
      <path d="M44 50q6 5 12 0" stroke="#8f9ae3" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <ellipse cx="50" cy="82" rx="22" ry="19" fill="#eceef5" />
      <rect x="35" y="62" width="30" height="7" rx="3.5" fill="#6e78cc" />
      <circle cx="50" cy="81" r="6" fill="#fff" stroke="#6e78cc" strokeWidth="3" /><circle cx="50" cy="81" r="2.5" fill="#8f9ae3" />
      <circle cx="22" cy="86" r="7" fill="#eceef5" /><circle cx="78" cy="86" r="7" fill="#eceef5" />
      <ellipse cx="50" cy="106" rx="16" ry="3" fill="none" stroke="#8f9ae3" strokeWidth="2.5" />
    </svg>
  );
}

interface Props { state?: RobotState; portrait?: boolean; talking?: boolean; asleep?: boolean }
type Scene = ReturnType<typeof import("./scene")["mountRobot"]>;

/** Reusable companion robot. It fills its parent box, cross-fades between states and watches the pointer. */
export default function Robot({ state = "idle", portrait = true, talking = false, asleep = false }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const scene = useRef<Scene>();

  useEffect(() => {
    let stopped = false;
    import("./scene")
      .then(({ mountRobot }) => {
        if (stopped || !canvas.current) return;
        scene.current = mountRobot(canvas.current);
        setReady(true);
      })
      .catch(() => { /* no WebGL or chunk failed: keep the flat drawing */ });
    const watch = (e: PointerEvent) => {
      const box = canvas.current?.getBoundingClientRect();
      if (!box) return;
      const clamp = (v: number) => Math.max(-1, Math.min(1, v));
      scene.current?.look(clamp((e.clientX - box.x - box.width / 2) / 400), clamp((box.y + box.height / 2 - e.clientY) / 400));
    };
    addEventListener("pointermove", watch, { passive: true });
    return () => { stopped = true; removeEventListener("pointermove", watch); scene.current?.dispose(); scene.current = undefined; };
  }, []);

  useEffect(() => { scene.current?.setState(state); }, [state, ready]);
  useEffect(() => { scene.current?.setView({ portrait, talking, asleep }); }, [portrait, talking, asleep, ready]);

  return (
    <div className="robot" role="img" aria-label={`BriefReady robot companion, ${asleep ? "napping" : state}`}>
      {!ready && <FlatRobot />}
      <canvas ref={canvas} aria-hidden="true" />
    </div>
  );
}
