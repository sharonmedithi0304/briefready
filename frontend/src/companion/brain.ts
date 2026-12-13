import { useSyncExternalStore } from "react";
import { apiContext, Anim, ANALYSIS_DONE, ANALYSIS_INTRO, CLASSIFY_INTRO, Ctx, explainPoint, explainScreen, findings, Line, localAnswer, nextStep,
  PROMPT_INTRO, READING, READING_STATUS, RESULTS_INTRO, resultsSummary, boardSummary, Screen, Stage, stageOf, STAGE_LABEL, understood, WELCOME, cats, groupSummary, radarSummary } from "./scripts";
import { askCompanion } from "./chat";
import { bring } from "./bring";

export interface Msg { role: "user" | "pip"; text: string; note?: string }
export interface Option { id: string; label: string; primary?: boolean }
export type Mode = "none" | "tour" | "explore";

export interface Snap {
  stage: Stage; stageLabel: string; screen: Screen; anim: Anim; line: string; spoken: number; speaking: boolean; status: string;
  muted: boolean; minimised: boolean; mode: Mode; tourStep: number; options: Option[]; needsPlay: boolean; target: string | null;
  chat: Msg[]; chatBusy: boolean; explainLabel: string; canSpeak: boolean; started: boolean; busy: boolean; celebrate: number;
}

export const TOUR_TOTAL = 5;
const synth: SpeechSynthesis | null = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const store = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };

function pickVoice(): SpeechSynthesisVoice | null {
  const v = synth?.getVoices() ?? [];
  const en = v.filter((x) => /^en[-_]/i.test(x.lang));
  const prefs = [/Google UK English Female/i, /Microsoft (Aria|Jenny|Sonia|Libby).*Online/i, /Samantha/i, /Karen|Moira|Tessa|Serena/i, /Google US English/i, /Zira|Hazel|Female/i];
  for (const re of prefs) { const hit = en.find((x) => re.test(x.name)); if (hit) return hit; }
  return en.find((x) => x.default) ?? en[0] ?? null;
}

/** Shared, app-level companion state. One instance for the whole session, so Scout never resets between sections. */
export class Brain {
  private snap: Snap = {
    stage: "welcome", stageLabel: STAGE_LABEL.welcome, screen: "landing", anim: "idle", line: "", spoken: 0, speaking: false, status: "",
    muted: store("pip-muted") === "1", minimised: store("pip-min") === "1" || (typeof innerWidth !== "undefined" && innerWidth < 900),
    mode: "none", tourStep: -1, options: [], needsPlay: false, target: null, chat: [], chatBusy: false, explainLabel: "Explain this",
    canSpeak: !!synth, started: false, busy: false, celebrate: 0,
  };
  private subs = new Set<() => void>();
  private ctx: Ctx | null = null;
  private token = 0;
  private statusTimer = 0;
  private spokeAt = 0;
  private findingIdx = 0;
  private promptSeen = false;
  private unlocked = false;
  private pending: Line | null = null;
  actions: { fillSample?: () => void } = {};
  private lens = false;
  private lensPhase = -1;

  constructor() {
    if (typeof window === "undefined") return;
    window.addEventListener("br-caption", this.onCaption as EventListener);
    window.addEventListener("br-station", this.onStation as EventListener);
  }

  // ---------- "Watch the lens work": Scout explains the landing story as it scrolls ----------
  /** Returns slower scroll timings so each step is read out before the next appears. */
  startLens() {
    this.lens = true; this.lensPhase = -1; this.set({ options: [], stageLabel: "The lens" });
    void this.play([{ text: "Let me show you how BriefReady works. Watch the lens read a client message.", anim: "explaining", speak: true, target: null }]);
    return { crewMs: 44000, stationMs: 32000 };
  }
  endLens(cancelled: boolean) {
    if (!this.lens) return;
    this.lens = false; this.promptSeen = true;
    if (this.ctx) this.set({ stageLabel: STAGE_LABEL[stageOf(this.ctx)] });
    if (cancelled) { this.token++; this.stopSpeech(); this.set({ anim: "idle", spoken: 1 }); return; }
    void this.play([{ text: "That's the whole loop! Now paste your own client request here and I'll read it with you.", anim: "happy", speak: true, target: "#request", after: "idle" }]);
  }
  private onCaption = (e: Event) => {
    if (!this.lens) return;
    const d = (e as CustomEvent<{ title: string; text: string }>).detail;
    void this.play([{ text: `${d.title}. ${d.text}`, anim: "explaining", speak: true, target: null }]);
  };
  private onStation = (e: Event) => {
    if (!this.lens) return;
    const d = (e as CustomEvent<{ phase: number; word: string; text: string }>).detail;
    if (d.phase === this.lensPhase) return;
    this.lensPhase = d.phase;
    void this.play([{ text: `Step ${d.phase + 1}, ${d.word}. ${d.text}`, anim: "explaining", speak: true, target: null }]);
  };

  subscribe = (fn: () => void) => { this.subs.add(fn); return () => { this.subs.delete(fn); }; };
  get = () => this.snap;
  private set(p: Partial<Snap>) {
    const keys = Object.keys(p) as (keyof Snap)[];
    if (keys.every((k) => this.snap[k] === p[k])) return; // nothing changed: skip re-render
    this.snap = { ...this.snap, ...p }; this.subs.forEach((f) => f());
  }

  // ---------- speech + subtitles ----------
  private stopSpeech() { try { synth?.cancel(); } catch { /* noop */ } window.clearInterval(this.spokeAt); this.set({ speaking: false }); }

  /** Resolves when the line has finished (spoken, or shown for a reading-time estimate). Subtitles are always updated. */
  private speakLine(text: string, token: number, aloud: boolean): Promise<void> {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => { if (done) return; done = true; window.clearInterval(this.spokeAt); window.clearTimeout(watchdog); if (token === this.token) this.set({ speaking: false, spoken: 1 }); resolve(); };
      const est = Math.max(1500, text.length * 58);
      const timed = () => {
        const t0 = performance.now();
        window.clearInterval(this.spokeAt);
        this.spokeAt = window.setInterval(() => {
          if (token !== this.token) return finish();
          const k = Math.min(1, (performance.now() - t0) / est);
          this.set({ spoken: k, speaking: false });
          if (k >= 1) finish();
        }, 60);
      };
      let watchdog = 0;
      if (!aloud || !synth) { timed(); return; }
      try {
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text);
        const voice = pickVoice(); if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = "en-US";
        u.rate = 1.02; u.pitch = 1.12; u.volume = 1;
        let started = false;
        u.onstart = () => { started = true; if (token === this.token) this.set({ speaking: true, needsPlay: false, spoken: 0 }); };
        u.onboundary = (e) => { if (token === this.token && e.name !== "sentence") this.set({ spoken: Math.min(1, (e.charIndex + (e.charLength || 4)) / text.length) }); };
        u.onend = finish;
        u.onerror = (e) => {
          if (e.error === "not-allowed" || e.error === "synthesis-failed") { this.pending = { text, anim: this.snap.anim }; if (token === this.token) this.set({ needsPlay: true, speaking: false }); timed(); }
          else finish();
        };
        // Autoplay can be blocked silently: if nothing starts quickly, fall back to subtitles and offer a play button.
        watchdog = window.setTimeout(() => { if (!started && token === this.token) { synth.cancel(); this.pending = { text, anim: this.snap.anim }; this.set({ needsPlay: true }); timed(); } }, 1800);
        synth.speak(u);
      } catch { timed(); }
    });
  }

  /** Plays lines one after another. A newer play() cancels the older one, so audio never overlaps. */
  async play(lines: Line[]) {
    const token = ++this.token;
    this.stopSpeech();
    for (const [i, l] of lines.entries()) {
      if (token !== this.token) return;
      const aloud = (l.speak ?? true) && !this.snap.muted;
      if (l.anim === "celebrating") this.set({ celebrate: this.snap.celebrate + 1 });
      this.set({ line: l.text, anim: l.anim, spoken: 0, target: l.target === undefined ? this.snap.target : l.target, needsPlay: false, started: true });
      if (!aloud) this.pending = { text: l.text, anim: l.anim };
      await this.speakLine(l.text, token, aloud);
      if (token !== this.token) return;
      if (i < lines.length - 1) await sleep(l.hold ?? 280);
    }
    if (token === this.token) { const last = lines[lines.length - 1]; this.set({ anim: last?.after ?? "idle" }); }
  }

  private say(text: string, anim: Anim, opts: Partial<Line> = {}) { return this.play([{ text, anim, speak: true, ...opts }]); }

  // ---------- user controls ----------
  setMuted = (m: boolean) => { save("pip-muted", m ? "1" : "0"); if (m) this.stopSpeech(); this.set({ muted: m }); };
  setMinimised = (m: boolean) => { save("pip-min", m ? "1" : "0"); this.set({ minimised: m }); };
  /** Explicit play/replay: speaks the current line aloud even when muted, because the user asked for it. */
  replay = async () => {
    const text = this.snap.line; if (!text) return;
    const token = ++this.token; this.stopSpeech();
    this.set({ spoken: 0, needsPlay: false });
    await this.speakLine(text, token, true);
  };
  unlock() { this.unlocked = true; if (this.snap.needsPlay && this.pending && !this.snap.muted) void this.replay(); }

  setMode = (m: Mode) => {
    if (m === "tour") return this.startTour();
    this.set({ mode: m, tourStep: -1, options: [], target: null });
    void this.say(m === "explore" ? "Sounds good! I'll stay right here on the side. Tap Explain this whenever you'd like a hand." : "Okay, tour is off.", m === "explore" ? "happy" : "idle");
  };
  choose = (id: string) => { if (id === "tour") this.startTour(); else this.setMode("explore"); };

  // ---------- reading mode (tied to the real busy flag) ----------
  private startReading() {
    window.clearInterval(this.statusTimer);
    let i = 0; this.set({ status: READING_STATUS[0], options: [] });
    this.statusTimer = window.setInterval(() => {
      const slow = this.ctx?.slow;
      i = Math.min(i + 1, READING_STATUS.length - 1);
      this.set({ status: slow ? "Still working. The server may be waking up…" : READING_STATUS[i] });
    }, 1700);
    void this.play([{ text: READING, anim: "reading", speak: true, target: "[data-co=composer], .dash-quick, main", after: "reading" }]);
  }
  private stopReading() { window.clearInterval(this.statusTimer); this.set({ status: "" }); }

  // ---------- reacting to the real app ----------
  sync(next: Ctx) {
    const prev = this.ctx; this.ctx = next;
    const stage = stageOf(next);
    this.set({ stage, stageLabel: STAGE_LABEL[stage], screen: next.screen, busy: next.busy, explainLabel: this.labelFor(next) });
    if (!prev) { this.onFirst(); return; }
    if (next.busy && !prev.busy) { this.startReading(); return; }
    if (!next.busy && prev.busy) { this.onBusyEnd(next); return; }
    if (next.busy) return;
    if (next.screen !== prev.screen) { this.onScreen(next, prev.screen); return; }
    if (next.screen === "landing" && next.tryVisible && !prev.tryVisible && !this.promptSeen) this.onPromptVisible();
  }

  private labelFor(c: Ctx): string {
    const act = cats(c.result).find((x) => x.id === c.activeId);
    switch (c.screen) {
      case "evidence": return act ? `Explain “${act.title}”` : "Explain this table";
      case "board": return "Explain this finding";
      case "radar": return "Explain the radar";
      case "dashboard": return "Explain my results";
      case "landing": return "Explain this step";
      default: return "Explain this";
    }
  }

  private onFirst() {
    void this.play([{ text: WELCOME, anim: "greeting", speak: true, after: "idle" }]);
    this.set({ options: [{ id: "tour", label: "Start guided tour", primary: true }, { id: "explore", label: "I'll explore myself" }] });
  }

  private onPromptVisible() {
    if (this.lens) return;
    this.promptSeen = true;
    if (this.snap.mode === "tour") return; // the tour narrates this itself
    // Passive scrolling should not interrupt: show it quietly, with a play button.
    void this.play([{ text: PROMPT_INTRO, anim: "explaining", speak: false, target: "#request", after: "idle" }]);
    this.set({ options: [] });
  }

  private onBusyEnd(c: Ctx) {
    this.stopReading();
    if (c.error) { void this.play([{ text: `Hmm, that didn't work. ${c.error} No worries, we can figure this out together. Try again in a moment.`, anim: "error", speak: true, target: null }]); return; }
    if (!c.result) return;
    const lines: Line[] = [{ text: understood(c.result, c.source), anim: "happy", speak: true, hold: 200 }];
    if (this.snap.mode === "tour") { void this.play(lines).then(() => this.tourArrived(c)); return; }
    lines.push(...this.stageLines(c));
    this.set({ options: [] });
    void this.play(lines);
  }

  private onScreen(c: Ctx, from: Screen) {
    this.set({ options: [] });
    this.findingIdx = 0;
    if (this.snap.mode === "tour" && this.tourArrived(c)) return;
    if (c.screen === "landing") { void this.say("Fresh start! Paste a new request whenever you're ready.", "greeting", { target: "#request" }); return; }
    if (from !== "landing" && sameStage(c.screen, from)) { void this.say(explainScreen(c), "explaining", { speak: false }); return; }
    void this.play(this.stageLines(c));
  }

  /** Narration for entering a section, built from the real data on that section. */
  private stageLines(c: Ctx): Line[] {
    switch (c.screen) {
      case "evidence": return [{ text: CLASSIFY_INTRO, anim: "explaining", speak: true, target: "[data-co=cards]" }, { text: groupSummary(c.result), anim: "explaining", speak: false, target: "[data-co=cards]" }];
      case "worlds": return [{ text: CLASSIFY_INTRO, anim: "explaining", speak: true, target: "main" }, { text: explainScreen(c), anim: "explaining", speak: false, target: "main" }];
      case "board": case "radar": case "compare": {
        const f = findings(c.result);
        return [
          { text: ANALYSIS_INTRO, anim: "processing", speak: true, target: null, hold: 700 },
          { text: c.screen === "compare" ? explainScreen(c) : ANALYSIS_DONE, anim: c.screen === "compare" ? "explaining" : "thinking", speak: true, target: null, hold: 200 },
          { text: c.screen === "board" ? (f[0] ? `${boardSummary(c.result)} First up: ${f[0].text}` : boardSummary(c.result)) : c.screen === "radar" ? radarSummary(c.result) : nextStep(c), anim: "explaining", speak: true, target: c.screen === "board" ? ".blockers, .kpis" : c.screen === "radar" ? ".radar-top" : null },
        ];
      }
      case "dashboard": return [{ text: RESULTS_INTRO, anim: "celebrating", speak: true, after: "happy" }, { text: resultsSummary(c.result, c.historyCount), anim: "explaining", speak: true }];
      default: return [];
    }
  }

  // ---------- Explain this + findings ----------
  explainThis = () => {
    const c = this.ctx; if (!c) return;
    const act = cats(c.result).find((x) => x.id === c.activeId);
    const text = explainScreen(c, this.findingIdx);
    if (c.screen === "board") this.findingIdx++;
    void this.play([{ text, anim: "explaining", speak: true, target: c.screen === "evidence" && act ? `#${CSS.escape(act.id)}` : c.screen === "evidence" ? "[data-co=cards]" : this.snap.target }]);
  };

  // ---------- guided tour over the REAL app ----------
  startTour = () => {
    this.set({ mode: "tour", options: [], tourStep: 0 });
    this.runTour(0);
  };
  nextTour = () => { const c = this.ctx; if (!c) return; const n = this.snap.tourStep + 1; if (n >= TOUR_TOTAL) { this.endTour(); return; } if (n >= 2 && !c.result) { void this.say("We need to analyse a request first. Pick a sample, then press Analyse request.", "confused", { target: "[data-co=composer]" }); return; } this.set({ tourStep: n }); this.runTour(n); };
  private endTour() { this.set({ mode: "explore", tourStep: -1, target: null }); void this.say("That's the whole tour! I'll stay here on the side. Tap Explain this any time.", "happy"); }
  /** Called when the app reaches a screen. Returns true if the tour handled it. */
  private tourArrived(c: Ctx): boolean {
    const at: Partial<Record<Screen, number>> = { evidence: 2, worlds: 2, board: 3, radar: 3, compare: 3, dashboard: 4 };
    const step = at[c.screen];
    if (step === undefined || step <= this.snap.tourStep) return false;
    this.set({ tourStep: step }); this.runTour(step, true); return true;
  }
  private runTour(step: number, arrived = false) {
    const c = this.ctx; if (!c) return;
    const sc = (sel: string) => bring(document.querySelector(sel));
    switch (step) {
      case 0: sc(".steps"); void this.play([{ text: "Great, let's do the tour! BriefReady works in four moves: paste, verify, expose and settle.", anim: "explaining", speak: true, target: ".steps" }]); break;
      case 1: sc("[data-co=composer]"); this.promptSeen = true; void this.play([{ text: PROMPT_INTRO, anim: "explaining", speak: true, target: "#request" }, { text: "Pick a sample or paste your own, then press Analyse request. I'll wait right here.", anim: "listening", speak: true, target: "[data-co=analyse]" }]); break;
      case 2: void this.play(this.stageLines(c)).then(() => this.say("Next, let's look at the analysis. Open the Risk board in the top bar.", "explaining", { target: "[data-co=nav-board]" })); break;
      case 3: void (arrived ? this.play(this.stageLines(c)).then(() => this.say("For the last stop, open the Dashboard in the top bar.", "explaining", { target: "[data-co=nav-dashboard]" })) : this.say("Open the Risk board in the top bar and I'll walk you through it.", "explaining", { target: "[data-co=nav-board]" })); break;
      case 4: void (arrived ? this.play(this.stageLines(c)).then(() => this.endTour()) : this.say("Open the Dashboard in the top bar for the final results.", "explaining", { target: "[data-co=nav-dashboard]" })); break;
    }
  }

  // ---------- typed conversation ----------
  ask = async (q: string) => {
    const c = this.ctx; const text = q.trim(); if (!text || !c || this.snap.chatBusy) return;
    const history = this.snap.chat.slice(-6).map((m) => ({ role: m.role === "user" ? "user" : "pip", text: m.text.slice(0, 400) }));
    this.set({ chat: [...this.snap.chat, { role: "user", text }], chatBusy: true, anim: "thinking" });
    const live = await askCompanion(text, apiContext(c), history);
    let reply: Msg; let anim: Anim = "explaining";
    if (live) reply = { role: "pip", text: live };
    else { const l = localAnswer(text, c, this.findingIdx); if (!l.understood) anim = "confused"; reply = { role: "pip", text: l.text, note: "Offline answer, built from what's on screen. No AI is connected." }; }
    this.set({ chat: [...this.snap.chat, reply], chatBusy: false });
    void this.play([{ text: reply.text, anim, speak: false }]);
  };
}

const sameStage = (a: Screen, b: Screen) => stageOf({ screen: a, busy: false, tryVisible: false }) === stageOf({ screen: b, busy: false, tryVisible: false });

export const brain = new Brain();
export const useBrain = () => useSyncExternalStore(brain.subscribe, brain.get, brain.get);


