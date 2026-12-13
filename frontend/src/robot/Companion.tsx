import { useEffect, useRef, useState } from "react";
import Robot from "./Robot";
import { askBrief } from "../model";
import { INTROS, SECTION_NAMES, sectionOf, type Workflow } from "./context";
import { answerFromData, explain, explainPanel, findings, reading, SLOW, WAITING, type Work } from "./explain";
import { useNarrator } from "./narrator";
import { adopted, SCRIPT } from "./script";
import { STATES, type RobotState } from "./states";

// Read once at load: the app clears the query string when the screen changes.
const preview = new URLSearchParams(location.search).has("robot");
const wide = matchMedia("(min-width:1280px)");
type Mode = "docked" | "floating";
const ANALYSIS_SCREENS = ["worlds", "board", "radar"];
const CONTROLS = "button,a,input,select,textarea,label,summary";
const SUGGESTIONS = ["What's missing?", "What should I ask?", "Can I quote now?"];
const NO_AI: Record<string, string> = {
  no_api_key: "AI answers aren't set up on this server.",
  unverified: "The AI's answer didn't match your brief, so I dropped it.",
  not_in_brief: "The AI found no answer to that in your brief.",
};
const PROMPT_FIELDS = '#request, [aria-label="Quick client request to analyse"]';
const savedMute = () => { try { return localStorage.getItem("br-voice") === "off"; } catch { return false; } };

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
  const [muted, setMuted] = useState(savedMute);
  const [listening, setListening] = useState(false); // the request box is taking dictation
  const voice = useNarrator(SCRIPT.welcome, muted || listening);
  const { narration, talking, say, add, stop } = voice;

  function toggleMute() {
    setMuted(!muted);
    try { localStorage.setItem("br-voice", muted ? "on" : "off"); } catch { /* storage unavailable */ }
  }

  // The robot's animation follows what it is saying.
  const moods = useRef(new Map<string, RobotState>());
  const mood = (lines: string[], state: RobotState, count = lines.length) => { lines.slice(0, count).forEach((l) => moods.current.set(l, state)); return lines; };

  const picked_ = useRef<{ key: string; el: HTMLElement } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  function unpick() { picked_.current?.el.classList.remove("bot-picked"); picked_.current = null; setSelected(null); }

  // Each of these is said once per visit or per brief, never on every click.
  const said = useRef({ input: false, analysis: false, results: false });
  const last = useRef(w);
  useEffect(() => {
    const before = last.current;
    last.current = w;
    const moved = w.screen !== before.screen;
    if (moved) said.current.input = false;
    if (w.source !== before.source) said.current = { ...said.current, analysis: false, results: false };

    if (moved || w.source !== before.source) unpick();

    if (w.busy && !before.busy) { unpick(); sent.current = false; asked.current++; setAsking(false); say(mood(reading(w.submitted), "reading")); }
    else if (before.busy && !w.busy) {
      if (w.error) say(mood([...SCRIPT.error, w.error], "error"));
      else if (w.source) {
        const done = mood(findings(w), "celebrating", 1);
        // A quick answer arrives while the request is still being read out, and that stays true.
        (sent.current ? say : add)(done);
      }
    } else if (w.slow && !before.slow) { sent.current = true; say(mood(SLOW, "processing")); }
    else if (w.source !== before.source && before.screen === "compare" && w.screen === "evidence") say(adopted(w));
    else if (w.source && w.source !== before.source && w.screen === "dashboard") say(explain("dashboard", w));
    else if (moved) {
      if (ANALYSIS_SCREENS.includes(w.screen) && !said.current.analysis) { said.current.analysis = true; say([...SCRIPT.analysis, ...explain("analysis", w).slice(0, 2)]); }
      else if (w.screen === "compare" && !said.current.results) { said.current.results = true; say(SCRIPT.results); }
      else stop();
    } else if (w.source && w.source === before.source && w.ready >= 85 && before.ready < 85) say(mood([...SCRIPT.safe], "celebrating"));
  }, [w.screen, w.busy, w.slow, w.source, w.ready]);

  // Still waiting after a moment: say so, and only so.
  const sent = useRef(false);
  const [pondering, setPondering] = useState(true); // thinking first, then processing while the wait goes on
  useEffect(() => {
    setPondering(true);
    if (!w.busy) return;
    const timer = setTimeout(() => { sent.current = true; add(mood(WAITING, "thinking")); }, 1200);
    const longer = setTimeout(() => setPondering(false), 2600);
    return () => { clearTimeout(timer); clearTimeout(longer); };
  }, [w.busy, add]);

  // Selecting another table or card explains it. Selecting the same one again stays quiet.
  useEffect(() => {
    const on = (e: Event) => {
      const target = e.target as Element;
      const el = target.closest?.<HTMLElement>("[data-explain]");
      const now = last.current;
      if (!el || now.busy) return;
      const control = target.closest(CONTROLS);
      if (control && control !== el && el.contains(control)) return;
      const key = el.dataset.explain!;
      if (picked_.current?.key === key) return;
      const lines = reports.current.get(key) ?? explainPanel(key, now); // a finished comparison speaks for its panel
      if (!lines.length) return;
      unpick();
      picked_.current = { key, el };
      el.classList.add("bot-picked");
      setSelected(key);
      const first = key.startsWith("output") && !said.current.results;
      if (first) said.current.results = true;
      say(first ? [...SCRIPT.results, ...lines] : lines);
    };
    document.addEventListener("click", on);
    return () => document.removeEventListener("click", on);
  }, [say]);

  // Comparisons and other server calls made by a screen.
  const [working, setWorking] = useState<string[]>([]);
  const reports = useRef(new Map<string, string[]>());
  const [reaction, react] = useReaction();
  useEffect(() => {
    const on = (e: Event) => {
      const { key, busy, failed, lines } = (e as CustomEvent<Work>).detail;
      setWorking((keys) => (busy ? [...keys.filter((k) => k !== key), key] : keys.filter((k) => k !== key)));
      if (busy) { reports.current.delete(key); say(mood(lines ?? [], "processing")); }
      else if (lines) {
        reports.current.set(key, lines);
        say(mood(lines, failed ? "error" : "celebrating", 1));
        if (!failed) react("celebrating", 3000);
      } else reports.current.delete(key);
    };
    addEventListener("br-work", on);
    return () => removeEventListener("br-work", on);
  }, [say]);

  // Typed questions: the backend's AI when it can give a checked answer, otherwise the brief's own data.
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const asked = useRef(0);
  async function ask(text: string) {
    const q = text.trim();
    if (q.length < 2 || w.busy || !w.source) return;
    const turn = ++asked.current;
    setQuestion("");
    setAsking(true);
    say(mood(["Let me check your brief."], "thinking"));
    let why = "I couldn't reach the AI just now.";
    let lines: string[] | null = null;
    try {
      const reply = await askBrief(w.source, q, w.points);
      if (reply.mode === "ai") lines = ["AI answer, checked against your brief.", ...reply.answer.split(/(?<=[.!?])\s+(?=[A-Z])/)];
      else why = NO_AI[reply.reason] ?? why;
    } catch { /* fall back to the brief's data */ }
    const now = last.current;
    if (turn !== asked.current || now.source !== w.source) return;
    setAsking(false);
    if (!lines) {
      const local = answerFromData(q, now);
      lines = local ? [`${why} This is straight from your brief.`, ...local]
        : [why, "I can't answer that one from the brief's data.", "Try asking about budget, deadline, what's missing, or what to ask."];
    }
    say(lines);
  }
  useEffect(() => { asked.current++; setAsking(false); }, [w.source]);

  // Reaching the prompt box, opening the final output, starting the tour and dictating.
  useEffect(() => {
    const atInput = () => { if (!said.current.input && !last.current.busy) { said.current.input = true; say(SCRIPT.input); } };
    const onFocus = (e: Event) => { if ((e.target as Element).matches?.(PROMPT_FIELDS)) atInput(); };
    const onTour = () => say(SCRIPT.tour);
    const onMic = (e: Event) => setListening((e as CustomEvent<boolean>).detail);
    document.addEventListener("focusin", onFocus);
    addEventListener("br-tour", onTour);
    addEventListener("br-mic", onMic);
    const form = w.screen === "landing" ? document.getElementById("try") : null;
    const seenForm = form ? new IntersectionObserver(([e]) => { if (e.isIntersecting) atInput(); }, { threshold: 0.4 }) : null;
    if (form) seenForm!.observe(form);
    return () => {
      seenForm?.disconnect();
      document.removeEventListener("focusin", onFocus);
      removeEventListener("br-tour", onTour);
      removeEventListener("br-mic", onMic);
    };
  }, [w.screen, say]);

  const seen = useRef({ text: w.text, source: w.source, ready: w.ready });
  useEffect(() => {
    const before = seen.current;
    seen.current = { text: w.text, source: w.source, ready: w.ready };
    if (w.source && w.source !== before.source) react("celebrating", 3000);
    else if (w.source && w.ready >= 85 && before.ready < 85) react("celebrating", 3000);
    else if (w.screen === "landing" && w.text !== before.text) react("reading", 1600);
  }, [w.text, w.source, w.ready]);

  const [picked, setPicked] = useState<RobotState | null>(null);
  const failed = !!w.error && (w.screen === "landing" || w.screen === "dashboard");
  const busy = w.busy || working.length > 0;
  const spoken = talking && narration ? moods.current.get(narration.lines[narration.at]) : undefined;
  const state: RobotState = picked ?? (busy ? spoken ?? (w.busy && pondering ? "thinking" : "processing") : asking ? "thinking"
    : spoken ?? (failed ? "error" : reaction ?? (talking ? "explaining" : "idle")));

  // Keep the sentence being spoken in view.
  const dialogue = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = dialogue.current, line = box?.querySelector<HTMLElement>("p.now");
    if (box) box.scrollTop = line ? line.offsetTop - 10 : 0;
  }, [narration?.id, narration?.at, open]);

  const message = narration ? narration.lines : [failed ? w.error : INTROS[section]];
  const current = narration ? Math.min(narration.at, narration.lines.length - 1) : 0;
  const caption = narration ? narration.lines[current] : "Subtitles appear here.";
  const blocked = voice.status === "blocked" && !muted && !!narration;
  const replay = () => narration && say([...narration.lines]);
  const muteButton = (
    <button className="bot-icon" onClick={toggleMute} aria-pressed={muted} aria-label={muted ? "Unmute voice" : "Mute voice"} title={muted ? "Unmute voice" : "Mute voice"}>{muted ? "🔇" : "🔊"}</button>
  );
  const playButton = blocked && <button className="primary bot-play" onClick={replay}>▶ Play voice</button>;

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
          {/* Screen readers stay quiet while the robot itself is speaking. */}
          <div ref={dialogue} className="bot-dialogue" role="log" aria-live={muted || voice.status !== "ok" ? "polite" : "off"}>
            {message.map((line, i) => <p key={i} className={talking && i === current ? "now" : ""}>{line}</p>)}
          </div>
          <div className="bot-caption" aria-label="Subtitles"><small>Subtitles</small><span>{caption}</span></div>
          {playButton}
          {voice.status === "unavailable" && <small>Voice isn't available in this browser. Subtitles still work.</small>}
          <div className="bot-controls">
            <button className="primary" onClick={() => say(selected ? reports.current.get(selected) ?? explainPanel(selected, w) : reports.current.get("cmp-changes") ?? explain(section, w))}>
              {section === "classification" || section === "analysis" ? "Explain this table" : "Explain this"}
            </button>
            <button className="bot-icon" disabled={!narration} onClick={replay} aria-label="Replay narration" title="Replay">↻</button>
            {muteButton}
          </div>
          {w.source && !w.busy && (
            <form className="bot-ask" onSubmit={(e) => { e.preventDefault(); void ask(question); }}>
              <div className="bot-controls">
                <input aria-label="Ask about this brief" placeholder="Ask about this brief" maxLength={300} value={question} onChange={(e) => setQuestion(e.target.value)} />
                <button className="ghost" disabled={asking || question.trim().length < 2}>Ask</button>
              </div>
              <div className="bot-chips">
                {SUGGESTIONS.map((s) => <button key={s} type="button" className="ghost" disabled={asking} onClick={() => void ask(s)}>{s}</button>)}
              </div>
              <small>Your question and brief may be sent to Google Gemini.</small>
            </form>
          )}
        </div>
      </aside>
      {!open && narration && (talking || blocked) && (
        <div className="bot-bubble" role="status" aria-label="Subtitles">
          <p>{caption}</p>
          <div className="bot-controls">{playButton}{muteButton}<button className="bot-icon" onClick={stop} aria-label="Dismiss" title="Dismiss">×</button></div>
        </div>
      )}
      {preview && (
        <div className="robot-preview" role="group" aria-label="Robot animation preview">
          {STATES.map((s) => <button key={s} className={s === picked ? "primary" : "ghost"} aria-pressed={s === picked} onClick={() => setPicked(s === picked ? null : s)}>{s}</button>)}
        </div>
      )}
    </>
  );
}
