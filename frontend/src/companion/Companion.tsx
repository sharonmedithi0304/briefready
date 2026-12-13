import { Component, lazy, Suspense, useEffect, useRef, useState } from "react";
import { brain, TOUR_TOTAL, useBrain } from "./brain";
import type { Ctx } from "./scripts";
import RobotFallback from "./RobotFallback";
import { bring } from "./bring";
import type { Point2 } from "./RobotScene";
import "./companion.css";

const RobotScene = lazy(() => import("./RobotScene"));
const webgl = (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })();

class Guard extends Component<{ fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/** Feeds the real app state to Pip. Add once inside App; it changes nothing in the app itself. */
export function useCompanionSync(ctx: Omit<Ctx, "tryVisible">, fillSample: () => void) {
  const [tryVisible, setTry] = useState(false);
  useEffect(() => {
    if (ctx.screen !== "landing") { setTry(false); return; }
    const el = document.getElementById("try"); if (!el) return;
    const io = new IntersectionObserver(([e]) => setTry(e.isIntersecting), { threshold: 0.3 });
    io.observe(el); return () => io.disconnect();
  }, [ctx.screen]);
  useEffect(() => { brain.actions.fillSample = fillSample; });
  useEffect(() => { brain.sync({ ...ctx, tryVisible }); },
    [ctx.screen, ctx.busy, ctx.slow, ctx.error, ctx.result, ctx.source, ctx.activeId, ctx.historyCount, tryVisible]); // eslint-disable-line react-hooks/exhaustive-deps
}

const ICON = {
  sound: "M4 9v6h4l5 4V5L8 9H4zm12.5 3a4 4 0 0 0-2.2-3.6v7.2a4 4 0 0 0 2.2-3.6z",
  mute: "M4 9v6h4l5 4V5L8 9H4zm12 .6L17.4 8 19 9.6 20.6 8 22 9.4 20.4 11 22 12.6 20.6 14 19 12.4 17.4 14 16 12.6 17.6 11z",
  replay: "M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z",
  min: "M5 12h14v2H5z", max: "M5 5h14v14H5V5zm2 2v10h10V7H7z",
};
const Ic = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d={d} /></svg>;

function Subtitle({ text, progress }: { text: string; progress: number }) {
  let cut = Math.floor(text.length * progress);
  if (progress < 1) { const sp = text.indexOf(" ", cut); cut = sp === -1 ? text.length : sp; } else cut = text.length;
  return <p className="pip-sub" aria-hidden="true"><span className="said">{text.slice(0, cut)}</span><span className="rest">{text.slice(cut)}</span></p>;
}

export default function Companion() {
  const s = useBrain();
  const root = useRef<HTMLElement>(null);
  const point = useRef<Point2 | null>(null);
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const [three, setThree] = useState(webgl);

  useEffect(() => { // first user gesture unlocks speech if the browser blocked autoplay
    const go = () => { brain.unlock(); removeEventListener("pointerdown", go); removeEventListener("keydown", go); };
    addEventListener("pointerdown", go); addEventListener("keydown", go);
    return () => { removeEventListener("pointerdown", go); removeEventListener("keydown", go); };
  }, []);
  useEffect(() => { // reserve a right gutter so the app is never covered; the full-bleed landing story is left untouched
    const on = !s.minimised, landing = s.screen === "landing";
    const apply = () => {
      const wide = on && innerWidth >= 1100;
      document.body.classList.toggle("pip-open", wide && !landing);
      document.body.classList.toggle("pip-landing", wide && landing);
    };
    apply(); addEventListener("resize", apply);
    return () => { removeEventListener("resize", apply); document.body.classList.remove("pip-open", "pip-landing"); };
  }, [s.minimised, s.screen]);
  useEffect(() => { log.current?.scrollTo({ top: 1e6, behavior: "smooth" }); }, [s.chat.length, s.chatBusy]);

  // Track the real element Pip is talking about: draw a ring around it and aim Pip's arm at it.
  const scrolled = useRef("");
  useEffect(() => {
    const sel = s.target; scrolled.current = "";
    if (!sel) { setRect(null); point.current = null; return; }
    const measure = () => {
      let el: Element | null = null; try { el = document.querySelector(sel); } catch { /* bad selector */ }
      if (!el) { setRect(null); point.current = null; return; }
      const r = el.getBoundingClientRect();
      if (s.anim === "explaining" && scrolled.current !== sel && (r.bottom < 70 || r.top > innerHeight - 40) && r.height < innerHeight * 0.8) { scrolled.current = sel; bring(el); }
      const vis = r.bottom > 60 && r.top < innerHeight && r.width > 0 && r.height > 0 && r.height < innerHeight * 0.9;
      setRect(vis && !s.minimised ? { x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 } : null);
      const me = root.current?.querySelector(".pip-canvas")?.getBoundingClientRect();
      if (me) { const dx = r.left + r.width / 2 - (me.left + me.width / 2), dy = (me.top + me.height * 0.4) - (r.top + r.height / 2); const n = Math.hypot(dx, dy) || 1; point.current = { x: dx / n, y: -dy / n }; }
    };
    measure(); const id = window.setInterval(measure, 150);
    addEventListener("scroll", measure, { passive: true }); addEventListener("resize", measure);
    return () => { window.clearInterval(id); removeEventListener("scroll", measure); removeEventListener("resize", measure); };
  }, [s.target, s.anim === "explaining", s.minimised]); // eslint-disable-line react-hooks/exhaustive-deps

  const robot = three
    ? <Guard fallback={<RobotFallback anim={s.anim} speaking={s.speaking} />}><Suspense fallback={<RobotFallback anim={s.anim} speaking={s.speaking} />}>
      <ErrorCatcher onFail={() => setThree(false)}><RobotScene anim={s.anim} speaking={s.speaking} minimised={s.minimised} celebrate={s.celebrate} pointRef={point} /></ErrorCatcher></Suspense></Guard>
    : <RobotFallback anim={s.anim} speaking={s.speaking} />;

  const send = () => { const q = draft.trim(); if (!q) return; setDraft(""); void brain.ask(q); };

  return (
    <>
      {rect && <div className="pip-ring" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} aria-hidden="true" />}
      <aside ref={root} className={`pip ${s.minimised ? "min" : ""} a-${s.anim}`} aria-label="Pip, your AI guide">
        <span className="pip-live" role="status" aria-live="polite">{s.line}</span>
        {s.minimised ? (
          <>
            {s.line && (s.speaking || s.needsPlay) && <button className="pip-bubble" onClick={() => brain.setMinimised(false)}>{s.line.length > 90 ? `${s.line.slice(0, 88)}…` : s.line}</button>}
            <button className="pip-avatar" onClick={() => brain.setMinimised(false)} aria-label="Open Pip, your AI guide" title="Open Pip">{robot}</button>
          </>
        ) : (
          <>
            <header className="pip-head">
              <span className="pip-name"><b>Pip</b><em>{s.stageLabel}</em></span>
              <span className="pip-ctl">
                <button className="pip-ic" onClick={() => brain.setMuted(!s.muted)} aria-pressed={s.muted} aria-label={s.muted ? "Unmute Pip" : "Mute Pip"} title={s.muted ? "Unmute" : "Mute"}><Ic d={s.muted ? ICON.mute : ICON.sound} /></button>
                <button className="pip-ic" onClick={() => void brain.replay()} aria-label="Replay what Pip said" title="Replay" disabled={!s.line}><Ic d={ICON.replay} /></button>
                <button className="pip-ic" onClick={() => brain.setMinimised(true)} aria-label="Minimise Pip" title="Minimise"><Ic d={ICON.min} /></button>
              </span>
            </header>
            <div className="pip-stage">{robot}</div>
            <div className="pip-talk">
              {s.status && <p className="pip-status"><i />{s.status}</p>}
              {s.line ? <Subtitle text={s.line} progress={s.spoken} /> : <p className="pip-sub rest">…</p>}
              {s.needsPlay && <button className="pip-play" onClick={() => brain.unlock()}>▶ Tap to hear Pip</button>}
              {!s.canSpeak && <small className="pip-note">This browser can't play speech, so Pip's words show here as subtitles.</small>}
            </div>
            {s.options.length > 0 && <div className="pip-opts">{s.options.map((o) => <button key={o.id} className={o.primary ? "primary" : "ghost"} onClick={() => brain.choose(o.id)}>{o.label}</button>)}</div>}
            {s.mode === "tour" && (
              <div className="pip-tour">
                <small>Guided tour · step {Math.max(1, s.tourStep + 1)} of {TOUR_TOTAL}</small>
                <span className="pip-dots">{Array.from({ length: TOUR_TOTAL }, (_, i) => <i key={i} className={i <= s.tourStep ? "on" : ""} />)}</span>
                <span className="pip-ctl">
                  {s.tourStep === 1 && <button className="ghost" onClick={() => brain.actions.fillSample?.()}>Fill a sample</button>}
                  <button className="primary" onClick={brain.nextTour}>{s.tourStep >= TOUR_TOTAL - 1 ? "Finish" : "Next"}</button>
                </span>
              </div>
            )}
            <div className="pip-actions">
              <button className="ghost" onClick={brain.explainThis} disabled={s.busy}>{s.explainLabel}</button>
              <button className={`ghost ${chatOpen ? "on" : ""}`} aria-expanded={chatOpen} onClick={() => setChatOpen(!chatOpen)}>Ask Pip</button>
              {s.options.length === 0 && <button className="ghost" onClick={() => brain.setMode(s.mode === "tour" ? "explore" : "tour")} title="Switch between the guided tour and exploring on your own">{s.mode === "tour" ? "Explore" : "Tour"}</button>}
            </div>
            {chatOpen && (
              <div className="pip-chat">
                <div className="pip-log" ref={log}>
                  {s.chat.length === 0 && <p className="pip-hint">Ask about what you're looking at, e.g. “why is this classified here?” or “what happens next?”</p>}
                  {s.chat.map((m, i) => <div key={i} className={`pip-msg ${m.role}`}><p>{m.text}</p>{m.note && <small>{m.note}</small>}</div>)}
                  {s.chatBusy && <div className="pip-msg pip"><p className="pip-typing"><i /><i /><i /></p></div>}
                </div>
                <div className="pip-ask">
                  <input value={draft} maxLength={400} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") send(); }} placeholder="Type a question…" aria-label="Ask Pip a question" />
                  <button className="primary" onClick={send} disabled={!draft.trim() || s.chatBusy}>Send</button>
                </div>
              </div>
            )}
          </>
        )}
      </aside>
    </>
  );
}

/** Catches WebGL runtime failures (context lost, shader errors) and switches to the flat robot. */
class ErrorCatcher extends Component<{ onFail: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}
