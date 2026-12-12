import { useEffect, useRef, useState } from "react";
import Robot from "./Robot";
import { explain, INTROS, SECTION_NAMES, sectionOf, type Workflow } from "./context";
import { STATES, type RobotState } from "./states";

// Read once at load: the app clears the query string when the screen changes.
const preview = new URLSearchParams(location.search).has("robot");
const wide = matchMedia("(min-width:1280px)");
type Mode = "docked" | "floating";

const savedChoice = (mode: Mode) => {
  try { const v = localStorage.getItem(`br-robot-${mode}`); return v === null ? undefined : v === "open"; } catch { return undefined; }
};

/** Keeps a short-lived reaction until it expires. */
function useReaction() {
  const [reaction, setReaction] = useState<{ state: RobotState; ms: number } | null>({ state: "greeting", ms: 3500 });
  useEffect(() => {
    if (!reaction) return;
    const timer = setTimeout(() => setReaction(null), reaction.ms);
    return () => clearTimeout(timer);
  }, [reaction]);
  return [reaction?.state, (state: RobotState, ms: number) => setReaction({ state, ms })] as const;
}

/**
 * The application-level companion. It is rendered once, outside the screen switch, and only CSS classes
 * change between docked, floating and minimised, so the robot is never remounted.
 */
export default function Companion(w: Workflow) {
  const [isWide, setWide] = useState(wide.matches);
  useEffect(() => {
    const on = () => setWide(wide.matches);
    wide.addEventListener("change", on);
    return () => wide.removeEventListener("change", on);
  }, []);
  // Docked beside the app screens. The landing page is full width, so there it stays out of the way.
  const mode: Mode = isWide && w.screen !== "landing" ? "docked" : "floating";
  const [choice, setChoice] = useState<Partial<Record<Mode, boolean>>>(() => ({ docked: savedChoice("docked") }));
  const open = choice[mode] ?? mode === "docked";
  const openButton = useRef<HTMLButtonElement>(null), minButton = useRef<HTMLButtonElement>(null);
  function toggle(next: boolean) {
    setChoice((c) => ({ ...c, [mode]: next }));
    try { localStorage.setItem(`br-robot-${mode}`, next ? "open" : "min"); } catch { /* storage unavailable */ }
    requestAnimationFrame(() => (next ? minButton : openButton).current?.focus({ preventScroll: true }));
  }

  // Which part of the Evidence screen was last used. Pointing at the companion itself changes nothing.
  const [focus, setFocus] = useState<"classification" | "results">("classification");
  useEffect(() => {
    const on = (e: Event) => {
      const stage = (e.target as Element).closest?.<HTMLElement>("[data-stage]")?.dataset.stage;
      if (stage === "classification" || stage === "results") setFocus(stage);
    };
    document.addEventListener("pointerover", on);
    document.addEventListener("focusin", on);
    return () => { document.removeEventListener("pointerover", on); document.removeEventListener("focusin", on); };
  }, []);
  useEffect(() => setFocus("classification"), [w.screen]);

  const section = sectionOf(w, focus);
  const [speech, setSpeech] = useState<{ lines: string[]; at: number } | null>(null);
  useEffect(() => setSpeech(null), [section, w.screen, w.source]);
  const talking = !!speech && speech.at < speech.lines.length;
  useEffect(() => {
    if (!speech || !talking) return;
    const timer = setTimeout(() => setSpeech({ ...speech, at: speech.at + 1 }), Math.max(2200, speech.lines[speech.at].length * 55));
    return () => clearTimeout(timer);
  }, [speech, talking]);

  const [reaction, react] = useReaction();
  const seen = useRef({ text: w.text, source: w.source, ready: w.ready });
  useEffect(() => {
    const before = seen.current;
    seen.current = { text: w.text, source: w.source, ready: w.ready };
    if (w.source && w.source !== before.source) react("happy", 2200);
    else if (w.source && w.ready >= 85 && before.ready < 85) react("celebrating", 3000);
    else if (w.screen === "landing" && w.text !== before.text) react("reading", 1600);
  }, [w.text, w.source, w.ready]);

  const [picked, setPicked] = useState<RobotState | null>(null);
  const failed = !!w.error && (w.screen === "landing" || w.screen === "dashboard");
  const state: RobotState = picked ?? (failed ? "error" : w.busy ? "processing" : talking ? "explaining" : reaction ?? "idle");

  const message = speech ? speech.lines : [failed ? w.error : w.busy ? "Checking your request now…" : INTROS[section]];
  const caption = talking ? speech!.lines[speech!.at] : speech ? "End of explanation." : "Captions will appear here.";
  const start = (lines: string[]) => setSpeech({ lines, at: 0 });

  return (
    <>
      <aside className={`companion ${mode} ${open ? "open" : "min"}`} aria-label="Robot companion"
        onKeyDown={(e) => { if (e.key === "Escape" && open) toggle(false); }}>
        <header>
          <div><b>Your companion</b><span className="bot-where">{SECTION_NAMES[section]}</span></div>
          <button ref={minButton} className="bot-icon" onClick={() => toggle(false)} aria-label="Minimise companion" title="Minimise">–</button>
        </header>
        <div className="bot-slot">
          <Robot state={state} />
          <button ref={openButton} className="bot-open" onClick={() => toggle(true)} aria-label="Expand companion" title="Expand companion" />
        </div>
        <div className="bot-body">
          <div className="bot-dialogue" role="log" aria-live="polite">
            {message.map((line, i) => <p key={line} className={talking && i === speech!.at ? "now" : ""}>{line}</p>)}
          </div>
          <div className="bot-caption" aria-label="Subtitles"><small>Subtitles</small><span>{caption}</span></div>
          <div className="bot-controls">
            <button className="primary" onClick={() => start(explain(section, w))}>Explain this</button>
            <button className="bot-icon" disabled={!speech} onClick={() => speech && start(speech.lines)} aria-label="Replay explanation" title="Replay (text only for now)">↻</button>
            <button className="bot-icon" disabled aria-label="Mute voice (voice not available yet)" title="Voice is not available yet">🔇</button>
          </div>
        </div>
      </aside>
      {preview && (
        <div className="robot-preview" role="group" aria-label="Robot animation preview">
          {STATES.map((s) => <button key={s} className={s === picked ? "primary" : "ghost"} aria-pressed={s === picked} onClick={() => setPicked(s === picked ? null : s)}>{s}</button>)}
        </div>
      )}
    </>
  );
}
