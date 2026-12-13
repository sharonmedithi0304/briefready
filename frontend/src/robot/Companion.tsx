import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Robot from "./Robot";
import { answer, CHIPS, explainTarget, type Reply } from "./ask";
import { explain, INTROS, SECTION_NAMES, sectionOf, type Section, type Workflow } from "./context";
import { useNarrator } from "./narrator";
import { adopted, analysed, SCRIPT } from "./script";
import { STATES, type RobotState } from "./states";

// Read once at load: the app clears the query string when the screen changes.
const preview = new URLSearchParams(location.search).has("robot");
const wide = matchMedia("(min-width:1280px)");
type Mode = "docked" | "floating";
const ANALYSIS_SCREENS = ["worlds", "board", "radar"];
// Scout sits open beside the risk cards on these screens. Elsewhere it waits behind the header pill.
const ANCHORED = ["evidence", "board"];
const PROMPT_FIELDS = '#request, [aria-label="Quick client request to analyse"]';
const savedMute = () => { try { return localStorage.getItem("br-voice") === "off"; } catch { return false; } };

const savedChoice = (mode: Mode) => {
  try { const v = localStorage.getItem(`br-scout-${mode}`); return v === null ? undefined : v === "open"; } catch { return undefined; }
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
 * change between docked, drawer and closed, so the robot is never remounted.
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
  const open = choice[mode] ?? (mode === "docked" && ANCHORED.includes(w.screen));
  const openButton = useRef<HTMLButtonElement>(null), minButton = useRef<HTMLButtonElement>(null);
  function toggle(next: boolean) {
    setChoice((c) => ({ ...c, [mode]: next }));
    try { localStorage.setItem(`br-scout-${mode}`, next ? "open" : "min"); } catch { /* storage unavailable */ }
    requestAnimationFrame(() => (next ? minButton : openButton).current?.focus({ preventScroll: true }));
  }

  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById("scout-slot")), []);
  const [atForm, setAtForm] = useState(false);
  useEffect(() => {
    if (w.screen !== "landing") return;
    const on = () => { const form = document.getElementById("try"); setAtForm(!!form && form.getBoundingClientRect().top < innerHeight * 0.6); };
    on();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); };
  }, [w.screen]);
  const showPill = w.screen !== "landing" || atForm || open;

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

  // Each of these is said once per visit or per brief, never on every click.
  const said = useRef({ input: false, analysis: false, results: false });
  const last = useRef(w);
  useEffect(() => {
    const before = last.current;
    last.current = w;
    const moved = w.screen !== before.screen;
    if (moved) said.current.input = false;
    if (w.source !== before.source) said.current = { ...said.current, analysis: false, results: false };

    if (w.busy && !before.busy) say(SCRIPT.processing);
    else if (before.busy && !w.busy) {
      if (w.error) say(SCRIPT.error);
      else if (w.source) (narration?.lines === SCRIPT.processing ? add : say)(analysed(w)); // a saved sample returns at once
    } else if (w.source !== before.source && before.screen === "compare" && w.screen === "evidence") say(adopted(w));
    else if (moved) {
      if (ANALYSIS_SCREENS.includes(w.screen) && !said.current.analysis) { said.current.analysis = true; say(SCRIPT.analysis); }
      else if (w.screen === "compare" && !said.current.results) { said.current.results = true; say(SCRIPT.results); }
      else stop();
    } else if (w.source && w.source === before.source && w.ready >= 85 && before.ready < 85) say(SCRIPT.safe);
  }, [w.screen, w.busy, w.source, w.ready]);

  // Reaching the prompt box, opening the final output, starting the tour and dictating.
  useEffect(() => {
    const atInput = () => { if (!said.current.input && !last.current.busy) { said.current.input = true; say(SCRIPT.input); } };
    const onFocus = (e: Event) => { if ((e.target as Element).matches?.(PROMPT_FIELDS)) atInput(); };
    const onClick = (e: Event) => {
      if (!said.current.results && (e.target as Element).closest?.('[data-stage="results"]')) { said.current.results = true; say(SCRIPT.results); }
    };
    const onTour = () => say(SCRIPT.tour);
    const onMic = (e: Event) => setListening((e as CustomEvent<boolean>).detail);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("click", onClick);
    addEventListener("br-tour", onTour);
    addEventListener("br-mic", onMic);
    const form = w.screen === "landing" ? document.getElementById("try") : null;
    const seenForm = form ? new IntersectionObserver(([e]) => { if (e.isIntersecting) atInput(); }, { threshold: 0.4 }) : null;
    if (form) seenForm!.observe(form);
    return () => {
      seenForm?.disconnect();
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("click", onClick);
      removeEventListener("br-tour", onTour);
      removeEventListener("br-mic", onMic);
    };
  }, [w.screen, say]);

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
  const state: RobotState = picked ?? (failed ? "error" : w.busy ? "processing" : reaction ?? (talking ? "explaining" : "idle"));

  const message = narration ? narration.lines : [failed ? w.error : INTROS[section]];
  const current = narration ? Math.min(narration.at, narration.lines.length - 1) : 0;
  const caption = narration ? narration.lines[current] : "Subtitles appear here.";
  const blocked = voice.status === "blocked" && !muted && !!narration;
  const confirmedPoint = w.points.find((p) => p.status === "confirmed" && p.quotes[0] && p.spans[0]);
  const proof = confirmedPoint && ["dashboard", "classification", "results"].includes(section) ? { quote: confirmedPoint.quotes[0].slice(0, 40), at: `${confirmedPoint.spans[0][0]}–${confirmedPoint.spans[0][1]}` } : null;
  const NEXT: Partial<Record<Workflow["screen"], { tab: string; label: string }>> = {
    dashboard: { tab: "Evidence", label: "check the evidence" }, evidence: { tab: "Risk board", label: "see the risks" },
    board: { tab: "Client reply", label: "ask the client" }, worlds: { tab: "Evidence", label: "check the evidence" },
    compare: { tab: "Radar", label: "see what is missing" }, radar: { tab: "Dashboard", label: "back to the dashboard" },
  };
  const next = w.points.length ? NEXT[w.screen] : undefined;
  const goTo = (tab: string) => [...document.querySelectorAll<HTMLButtonElement>("nav button")].find((b) => b.textContent?.trim().startsWith(tab))?.click();
  const sectionAfter = (tab: string, wf: Workflow): Section => sectionOf({ ...wf, screen: ({ Evidence: "evidence", "Risk board": "board", "Client reply": "compare", Radar: "radar", Dashboard: "dashboard" } as Record<string, Workflow["screen"]>)[tab] ?? wf.screen, busy: false }, "classification");
  const [thread, setThread] = useState<{ q: string; r: Reply }[]>([]);
  const [draft, setDraft] = useState("");
  const threadEnd = useRef<HTMLDivElement>(null);
  const ask = (q: string) => {
    const text = q.trim().slice(0, 140); if (!text) return;
    const r = answer(text, w);
    setThread((t) => [...t.slice(-2), { q: text, r }]); setDraft("");
    setTimeout(() => threadEnd.current?.scrollIntoView({ block: "nearest" }), 30);
  };
  useEffect(() => setThread([]), [w.source]); // a different brief starts a fresh conversation

  // "Explain this" on a risk alert, or resting on a 3D block: summarise that one item from the verified result.
  const [lit, setLit] = useState(0);
  useEffect(() => {
    if (!lit) return;
    const timer = setTimeout(() => setLit(0), 2200);
    return () => clearTimeout(timer);
  }, [lit]);
  const latest = useRef({ w, open, toggle });
  latest.current = { w, open, toggle };
  useEffect(() => {
    let timer = 0;
    const show = (id: string) => {
      const found = explainTarget(id, latest.current.w);
      if (!found) return;
      setThread((t) => [...t.filter((x) => x.q !== found.q).slice(-2), found]);
      setLit((v) => v + 1);
      react("explaining", 2200);
      setTimeout(() => threadEnd.current?.scrollIntoView({ block: "nearest" }), 30);
    };
    const onExplain = (e: Event) => {
      const { id, hover } = (e as CustomEvent<{ id: string; hover?: boolean }>).detail;
      clearTimeout(timer);
      if (!hover) { if (!latest.current.open) latest.current.toggle(true); show(id); }
      // Hovering never opens the drawer by itself, and passing over a block is ignored.
      else if (id && latest.current.open) timer = window.setTimeout(() => show(id), 350);
    };
    addEventListener("br-explain", onExplain);
    return () => { clearTimeout(timer); removeEventListener("br-explain", onExplain); };
  }, []);
  const replay = () => narration && say([...narration.lines]);
  const muteButton = (
    <button className="bot-icon" onClick={toggleMute} aria-pressed={muted} aria-label={muted ? "Unmute voice" : "Mute voice"} title={muted ? "Unmute voice" : "Mute voice"}>{muted ? "🔇" : "🔊"}</button>
  );
  const playButton = blocked && <button className="primary bot-play" onClick={replay}>▶ Play voice</button>;

  return (
    <>
      {slot && showPill && createPortal(
        <button ref={openButton} className="scout-pill" onClick={() => toggle(!open)} aria-expanded={open} aria-controls="scout-panel">
          <i aria-hidden="true" /><span aria-hidden="true">🤖</span><b>Ask Scout</b><span className="scout-status">• {w.busy ? "Reading" : failed ? "Check message" : "Ready"}</span>
        </button>, slot)}
      <aside id="scout-panel" className={`companion ${mode} ${open ? "open" : "closed"} ${lit ? "lit" : ""}`} aria-label="Scout, your companion"
        onKeyDown={(e) => { if (e.key === "Escape" && open) toggle(false); }}>
        <header>
          <div><b>Scout</b><span className="bot-where">{SECTION_NAMES[section]}</span></div>
          <button ref={minButton} className="bot-icon" onClick={() => toggle(false)} aria-label="Close Scout" title="Close">×</button>
        </header>
        <div className="bot-slot">
          <Robot state={state} />
        </div>
        <div className="bot-body">
          {/* Screen readers stay quiet while the robot itself is speaking. */}
          <div className="bot-dialogue" hidden={thread.length > 0} role="log" aria-live={muted || voice.status !== "ok" ? "polite" : "off"}>
            {message.map((line, i) => <p key={i} className={talking && i === current ? "now" : ""}>{line}</p>)}
          </div>
          {narration && <div className="bot-caption" aria-label="Subtitles"><small>Subtitles</small><span>{caption}</span></div>}
          {proof && !thread.length && <div className="bot-proof"><b>✓ Verified in code</b><span>“{proof.quote}” at characters {proof.at}</span></div>}
          {playButton}
          {voice.status === "unavailable" && <small>Voice isn't available in this browser. Subtitles still work.</small>}
          {w.points.length > 0 && (
            <div className="bot-ask">
              {thread.length > 0 && (
                <div className="bot-thread" role="log" aria-live="polite">
                  {thread.map((t, i) => (
                    <div key={i} className="bot-qa">
                      <p className="q">{t.q}</p>
                      {t.r.lines.map((l, j) => <p key={j} className="a">{l}</p>)}
                      {t.r.cites.map((ci, j) => <span key={j} className="cite">“{ci.quote}” · {ci.at}</span>)}
                      {t.r.copy && <button className="ghost bot-copy" onClick={() => navigator.clipboard?.writeText(t.r.copy!)}>Copy draft</button>}
                    </div>
                  ))}
                  <div ref={threadEnd} />
                </div>
              )}
              <div className="bot-chips">{CHIPS.map((c) => { const label = c.replace("{r}", String(w.ready)); return <button key={c} className="chip" onClick={() => ask(label)}>{label}</button>; })}</div>
              <form className="bot-input" onSubmit={(e) => { e.preventDefault(); ask(draft); }}>
                <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={140} placeholder="Ask Scout about budget, timeline, scope, or risks..." aria-label="Ask about this brief" />
                <button type="submit" className="primary" aria-label="Ask" disabled={!draft.trim()}>↑</button>
              </form>
            </div>
          )}
          {next && <button className="ghost bot-next" onClick={() => { goTo(next.tab); say(explain(sectionAfter(next.tab, w), w)); }}>Next: {next.label} →</button>}
          <div className="bot-controls">
            <button className="primary" onClick={() => say(explain(section, w))}>Explain this</button>
            <button className="bot-icon" disabled={!narration} onClick={replay} aria-label="Replay narration" title="Replay">↻</button>
            {muteButton}
          </div>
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
