import { useEffect, useRef, useState } from "react";
import Robot from "./Robot";
import { useFloat } from "./float";
import { phaseTalk, STEPS_TALK, XRAY_TALK, type Spot } from "./guide";
import { answer, CHIPS, explainTarget, type Reply } from "./ask";
import { explain, INTROS, SECTION_NAMES, sectionOf, type Section, type Workflow } from "./context";
import { chooseVoice, chosenVoice, useNarrator, useVoices } from "./narrator";
import { adopted, analysed, SCRIPT } from "./script";
import { STATES, type RobotState } from "./states";
import { useTour, type TourApp } from "./useTour";
import { FEATURES } from "./guide";

// Read once at load: the app clears the query string when the screen changes.
const preview = new URLSearchParams(location.search).has("robot");
const wide = matchMedia("(min-width:1280px)");
const ANALYSIS_SCREENS = ["worlds", "board", "radar"];
const PROMPT_FIELDS = '#request, [aria-label="Quick client request to analyse"]';
const savedMute = () => { try { return localStorage.getItem("br-voice") === "off"; } catch { return false; } };

const seenTour = () => { try { return localStorage.getItem("br-tour-seen") === "1"; } catch { return true; } };
const rememberTour = () => { try { localStorage.setItem("br-tour-seen", "1"); } catch { /* storage unavailable */ } };
const NAP_AFTER = 45_000;
/** What each screen is about, for narration that has no more precise spot. */
const SCREEN_SPOT: Record<Workflow["screen"], Spot> = {
  landing: { sel: ".composer .panel" }, dashboard: { sel: ".hero-card", side: "above" }, evidence: { sel: ".meter", side: "above" },
  board: { sel: ".kpis", side: "above" }, worlds: { sel: ".stage2" }, compare: { sel: ".cmp-grid .rev", side: "above" }, radar: { sel: ".radar-top", side: "above" },
};

/** True after a while with no pointer, key or scroll activity. */
function useIdle(ms: number) {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let timer = 0;
    const wake = () => { setIdle(false); clearTimeout(timer); timer = window.setTimeout(() => setIdle(true), ms); };
    const events = ["pointermove", "pointerdown", "keydown", "scroll"];
    events.forEach((e) => addEventListener(e, wake, { passive: true }));
    wake();
    return () => { clearTimeout(timer); events.forEach((e) => removeEventListener(e, wake)); };
  }, [ms]);
  return idle;
}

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
 * The application-level companion: a robot floating in the bottom-right corner. It is rendered once, outside
 * the screen switch, so the same canvas stays mounted while it parks, chats and flies around on the tour.
 */
export default function Companion({ go, demo, ...w }: Workflow & TourApp) {
  const [open, setOpen] = useState(false);
  const orb = useRef<HTMLButtonElement>(null), closeButton = useRef<HTMLButtonElement>(null);
  function toggle(next: boolean) {
    setOpen(next);
    requestAnimationFrame(() => (next ? closeButton : orb).current?.focus({ preventScroll: true }));
  }
  const [invite, setInvite] = useState(() => !seenTour());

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

  const voices = useVoices();
  const [voiceName, setVoiceName] = useState(chosenVoice);

  function toggleMute() {
    setMuted(!muted);
    try { localStorage.setItem("br-voice", muted ? "on" : "off"); } catch { /* storage unavailable */ }
  }

  const tour = useTour(w, { go, demo }, narration, say, stop);
  const touring = !!tour.stopAt;
  const busyTouring = useRef(touring); // while on tour, nothing else may interrupt
  busyTouring.current = touring;
  function startTour() { setOpen(false); setInvite(false); rememberTour(); tour.start(); }

  // Each of these is said once per visit or per brief, never on every click.
  const said = useRef({ input: false, analysis: false, results: false });
  const last = useRef(w);
  useEffect(() => {
    const before = last.current;
    last.current = w;
    const moved = w.screen !== before.screen;
    if (moved) said.current.input = false;
    if (w.source !== before.source) said.current = { ...said.current, analysis: false, results: false };

    if (busyTouring.current) return;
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
    const atInput = () => { if (!busyTouring.current && !said.current.input && !last.current.busy) { said.current.input = true; say(SCRIPT.input); } };
    const onFocus = (e: Event) => { if ((e.target as Element).matches?.(PROMPT_FIELDS)) atInput(); };
    const onClick = (e: Event) => {
      if (!busyTouring.current && !said.current.results && (e.target as Element).closest?.('[data-stage="results"]')) { said.current.results = true; say(SCRIPT.results); }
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
  const idle = useIdle(NAP_AFTER);
  const asleep = idle && !talking && !w.busy && !touring && !open;
  const state: RobotState = picked ?? (failed ? "error" : w.busy ? "processing" : tour.stopAt ? tour.stopAt.pose : reaction ?? (talking ? "explaining" : "idle"));

  const message = narration ? narration.lines : [failed ? w.error : INTROS[section]];
  const current = narration ? Math.min(narration.at, narration.lines.length - 1) : 0;
  const caption = narration ? narration.lines[current] : "Subtitles appear here.";
  const blocked = voice.status === "blocked" && !muted && !!narration;
  const confirmedPoint = w.points.find((p) => p.status === "confirmed" && p.quotes[0] && p.spans[0]);
  const proof = confirmedPoint && ["dashboard", "classification", "results"].includes(section) ? { quote: confirmedPoint.quotes[0].slice(0, 40), at: `${confirmedPoint.spans[0][0]}–${confirmedPoint.spans[0][1]}` } : null;
  const NEXT: Partial<Record<Workflow["screen"], { screen: Workflow["screen"]; label: string }>> = {
    dashboard: { screen: "evidence", label: "check the evidence" }, evidence: { screen: "board", label: "see the risks" },
    board: { screen: "compare", label: "ask the client" }, worlds: { screen: "evidence", label: "check the evidence" },
    compare: { screen: "radar", label: "see what is missing" }, radar: { screen: "dashboard", label: "back to the dashboard" },
  };
  const next = w.points.length ? NEXT[w.screen] : undefined;
  const [thread, setThread] = useState<{ q: string; r: Reply }[]>([]);
  const threadEnd = useRef<HTMLDivElement>(null);
  const ask = (q: string) => {
    const r = answer(q, w);
    setThread((t) => [...t.slice(-2), { q, r }]);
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

  // Landing sections are explained as they come into view; the robot flies from item to item.
  const [phase, setPhase] = useState(-1);
  const [scene, setScene] = useState(-1); // which part of the opening story is on screen
  const spots = useRef(new Map<string, Spot>());
  const tell = (talk: { lines: string[]; spots: Spot[] }) => {
    talk.lines.forEach((line, i) => spots.current.set(line, talk.spots[i]));
    say(talk.lines);
  };
  useEffect(() => {
    if (w.screen !== "landing") return;
    const heard = new Set<string>();
    const busy = () => busyTouring.current || latest.current.w.busy;
    const watch = ([[".steps", STEPS_TALK], [".xray", XRAY_TALK]] as const).map(([sel, talk]) => {
      const el = document.querySelector(sel);
      const io = new IntersectionObserver(([e]) => {
        if (e.isIntersecting && !heard.has(sel) && !busy()) { heard.add(sel); tell(talk); }
      }, { threshold: 0.6 });
      if (el) io.observe(el);
      return io;
    });
    const onScene = (e: Event) => {
      const { step, title, text } = (e as CustomEvent<{ step: number; title: string; text: string }>).detail;
      setScene(step);
      if (step > 0 && !busy()) say([`${title}. ${text}`]);
    };
    addEventListener("br-scene", onScene);
    const onPhase = (e: Event) => {
      const step = (e as CustomEvent<number>).detail;
      setPhase(step);
      if (step >= 0 && !busy()) tell(phaseTalk(step));
    };
    addEventListener("br-phase", onPhase);
    return () => { setPhase(-1); setScene(-1); watch.forEach((io) => io.disconnect()); removeEventListener("br-phase", onPhase); removeEventListener("br-scene", onScene); };
  }, [w.screen]);

  // The line being spoken decides where the robot is.
  const at = narration ? Math.min(narration.at, narration.lines.length - 1) : 0;
  const line = narration?.lines[at];
  // On the opening screen the story's own robot does the explaining: ours steps out of the way.
  const hero = w.screen === "landing" && scene >= 0;
  useEffect(() => { dispatchEvent(new CustomEvent("br-talk", { detail: hero && talking })); }, [hero, talking]);
  const spot: Spot | null = hero ? null : tour.stopAt
    ? tour.stopAt.spots?.[at] ?? { sel: tour.stopAt.target.find((t) => document.querySelector(t)) ?? tour.stopAt.target[0] }
    : talking && line && spots.current.has(line) ? spots.current.get(line)!
    : phase >= 0 ? phaseTalk(phase).spots[0] // the robot rides the Scan to Watch rail, speaking or not
    : talking && narration!.id > 0 ? SCREEN_SPOT[w.screen] : null;
  const cardBox = useRef<HTMLDivElement>(null);
  // Once the tour has run or the robot was minimised it parks in the corner as a small round badge.
  const docked = !invite && !touring && !hero;
  const place = useFloat(docked ? null : spot, cardBox, touring ? 300 : 250, hero, docked);

  // Highlight it, and tap it if the page should react too.
  useEffect(() => {
    if (!spot) return;
    let el: HTMLElement | null = null;
    const timer = setTimeout(() => {
      el = document.querySelector<HTMLElement>(spot.sel);
      el?.classList.add("bot-spot");
      if (spot.tap) el?.click();
    }, 60);
    return () => { clearTimeout(timer); el?.classList.remove("bot-spot"); };
  }, [spot?.sel, tour.stopAt?.id, line]);
  const muteButton = (
    <button className="bot-icon" onClick={toggleMute} aria-pressed={muted} aria-label={muted ? "Unmute voice" : "Mute voice"} title={muted ? "Unmute voice" : "Mute voice"}>{muted ? "🔇" : "🔊"}</button>
  );
  const playButton = blocked && <button className="primary bot-play" onClick={replay}>▶ Play voice</button>;

  const card = tour.stopAt;
  const progress = touring ? Math.round(((tour.index + 1) / tour.total) * 100) : 0;
  return (
    <>
      {touring && tour.box && <div className="tour-light" aria-hidden="true" style={{ left: tour.box.x, top: tour.box.y, width: tour.box.w, height: tour.box.h }} />}
      {open && !touring && (
        <aside id="scout-panel" className={`companion ${lit ? "lit" : ""} ${docked ? "docked" : ""}`} aria-label="Scout, your companion"
          onKeyDown={(e) => { if (e.key === "Escape") toggle(false); }}>
          <header>
            <div><b>Scout</b><span className="bot-where">{SECTION_NAMES[section]}</span></div>
            <button ref={closeButton} className="bot-icon" onClick={() => toggle(false)} aria-label="Close Scout" title="Close">×</button>
          </header>
          <div className="bot-body">
            {/* Screen readers stay quiet while the robot itself is speaking. */}
            <div className="bot-dialogue" hidden={thread.length > 0} role="log" aria-live={muted || voice.status !== "ok" ? "polite" : "off"}>
              {message.map((line, i) => <p key={i} className={talking && i === current ? "now" : ""}>{line}</p>)}
            </div>
            {narration && <div className="bot-caption" aria-label="Subtitles"><small>Subtitles</small><span>{caption}</span></div>}
            {proof && !thread.length && <div className="bot-proof"><b>✓ Verified in code</b><span>“{proof.quote}” at characters {proof.at}</span></div>}
            {playButton}
            {voices.length > 1 && (
              <label className="bot-voice">Voice
                <select value={voiceName} onChange={(e) => { chooseVoice(e.target.value); setVoiceName(e.target.value); say(["Hi. This is how I sound now."]); }}>
                  <option value="">Softest available</option>
                  {voices.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
                </select>
              </label>
            )}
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
              </div>
            )}
            <button className="ghost bot-next" onClick={startTour}>🧭 Take the guided tour</button>
            {next && <button className="ghost bot-next" onClick={() => { go(next.screen); say(explain(sectionOf({ ...w, screen: next.screen, busy: false }, "classification"), w)); }}>Next: {next.label} →</button>}
            <div className="bot-controls">
              <button className="primary" onClick={() => say(explain(section, w))}>Explain this</button>
              <button className="bot-icon" disabled={!narration} onClick={replay} aria-label="Replay narration" title="Replay">↻</button>
              {muteButton}
            </div>
          </div>
        </aside>
      )}
      <div className={`buddy ${touring ? "touring" : ""} ${open ? "chatting" : ""} ${asleep ? "asleep" : ""} ${hero ? "corner" : ""} ${docked ? "docked" : ""}`}
        style={{ width: place.w, height: place.h, transform: `translate3d(${place.x}px,${place.y}px,0)`, "--cx": `${place.cx}px`, "--cy": `${place.cy}px` } as React.CSSProperties}>
        {card && (
          <div ref={cardBox} className="buddy-card tour-card" role="dialog" aria-label={`Guided tour: ${card.title}`}>
            {card.feature && <span className="tour-tag">New feature {card.feature} of 3 · {FEATURES[card.feature]}</span>}
            <div className="tour-head"><b>{card.title}</b><small>{tour.index + 1} of {tour.total}</small></div>
            <div className="tour-bar"><i style={{ width: `${progress}%` }} /></div>
            <p aria-live={muted || voice.status !== "ok" ? "polite" : "off"}>{tour.waiting ? "Reading the sample…" : narration ? caption : card.lines(w).join(" ")}</p>
            <div className="bot-controls">
              <button className="bot-icon" onClick={tour.back} disabled={tour.index === 0} aria-label="Previous stop" title="Back (←)">←</button>
              <button className="primary" onClick={tour.next} disabled={tour.waiting}>{tour.index + 1 === tour.total ? "Finish" : "Next →"}</button>
              <button className="bot-icon" onClick={() => tour.setAuto(!tour.auto)} aria-pressed={tour.auto} aria-label="Autoplay" title={tour.auto ? "Pause autoplay" : "Autoplay"}>{tour.auto ? "⏸" : "⏵"}</button>
              <button className="bot-icon" onClick={tour.replay} aria-label="Replay this stop" title="Replay">↻</button>
              {muteButton}
              <button className="bot-icon" onClick={() => tour.end()} aria-label="Exit tour" title="Exit (Esc)">×</button>
            </div>
            {playButton}
          </div>
        )}
        {!touring && !open && ((narration && (talking || blocked)) || invite) && (
          <div ref={cardBox} className="buddy-card" role="status" aria-label="Subtitles">
            <p>{narration && (talking || blocked) ? caption : "Want a one-minute tour?"}</p>
            <div className="bot-controls">
              {invite && <button className="primary" onClick={startTour}>Take the tour</button>}
              {playButton}{muteButton}
              <button className="bot-icon" onClick={() => { stop(); setInvite(false); rememberTour(); }} aria-label="Dismiss" title="Dismiss">×</button>
            </div>
          </div>
        )}
        <button ref={orb} className={`orb ${lit ? "lit" : ""}`} onClick={() => (touring ? tour.next() : toggle(!open))}
          aria-label={touring ? "Next tour stop" : open ? "Close Scout" : "Ask Scout"} aria-expanded={open} title={touring ? "Next" : "Ask Scout"}>
          <Robot state={state} portrait={docked} talking={talking && !muted} asleep={asleep} />
          {asleep && <span className="zzz" aria-hidden="true">z z z</span>}
          {w.points.length > 0 && !touring && !spot && <span className={`orb-score ${w.ready >= 85 ? "safe" : ""}`} aria-label={`${w.ready}% ready`}>{w.ready}%</span>}
        </button>
      </div>
      {preview && (
        <div className="robot-preview" role="group" aria-label="Robot animation preview">
          {STATES.map((s) => <button key={s} className={s === picked ? "primary" : "ghost"} aria-pressed={s === picked} onClick={() => setPicked(s === picked ? null : s)}>{s}</button>)}
        </div>
      )}
    </>
  );
}
