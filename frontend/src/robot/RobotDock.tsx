import Robot from "./Robot";
import "./robot.css";

/**
 * Persistent corner mount for the companion. Mounted once at the root of <App />, so it
 * survives every screen change (landing, results, dashboard) without touching their code.
 * Phase 1: purely visual. It ignores pointer events, so it can never block existing UI.
 */
export default function RobotDock() {
  return <div className="br-robot-dock" aria-hidden="true"><Robot size={84} /></div>;
}
