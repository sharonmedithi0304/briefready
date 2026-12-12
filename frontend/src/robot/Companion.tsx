import { useEffect, useState } from "react";
import Robot from "./Robot";
import { STATES, type RobotState } from "./states";

// Read once at load: the app clears the query string when the screen changes.
const preview = new URLSearchParams(location.search).has("robot");

/** The corner companion: greets once, then idles. Add ?robot to the address to try every state. */
export default function Companion() {
  const [state, setState] = useState<RobotState>("greeting");

  useEffect(() => {
    const timer = setTimeout(() => setState((s) => (s === "greeting" ? "idle" : s)), 3500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <div className="companion"><Robot state={state} /></div>
      {preview && (
        <div className="robot-preview" role="group" aria-label="Robot animation preview">
          {STATES.map((s) => <button key={s} className={s === state ? "primary" : "ghost"} aria-pressed={s === state} onClick={() => setState(s)}>{s}</button>)}
        </div>
      )}
    </>
  );
}
