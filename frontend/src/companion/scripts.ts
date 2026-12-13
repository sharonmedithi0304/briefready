import { byCategory, Point, readinessOf, resolved, Result, Status } from "../model";

export type Screen = "landing" | "dashboard" | "evidence" | "worlds" | "board" | "compare" | "radar";
export type Stage = "welcome" | "prompt" | "reading" | "classification" | "analysis" | "results";
export type Anim = "idle" | "greeting" | "listening" | "reading" | "thinking" | "processing" | "explaining" | "confused" | "happy" | "celebrating" | "error";

export interface Line {
  text: string;
  anim: Anim;
  /** Speak aloud. Subtitles always show. */
  speak?: boolean;
  /** CSS selector of the real element Scout points at. */
  target?: string | null;
  hold?: number;
  after?: Anim;
}

/** Everything Scout may know about the live app. Nothing here is invented: it is all read from App state. */
export interface Ctx {
  screen: Screen;
  busy: boolean;
  slow: boolean;
  error: string;
  source: string;
  result: Result | null;
  activeId: string;
  historyCount: number;
  tryVisible: boolean;
}

export const stageOf = (c: Pick<Ctx, "screen" | "busy" | "tryVisible">): Stage =>
  c.busy ? "reading"
    : c.screen === "landing" ? (c.tryVisible ? "prompt" : "welcome")
      : c.screen === "evidence" || c.screen === "worlds" ? "classification"
        : c.screen === "dashboard" ? "results" : "analysis";

export const STAGE_LABEL: Record<Stage, string> = {
  welcome: "Welcome", prompt: "Your request", reading: "Reading", classification: "Classification", analysis: "Analysis", results: "Results",
};

/** The scripted lines you asked for, kept word for word. */
export const WELCOME = "Hey there! Welcome to BriefReady! I'm Scout, your little AI companion. I'll be right here to guide you through everything. Want me to show you how it works? Let's get started!";
export const PROMPT_INTRO = "Alright! This is where you give BriefReady the client's request. You can type or paste it here. Once you're done, I'll take a look and help organise everything.";
export const READING = "Okay! Let me read through this carefully. Give me a moment...";
export const READING_STATUS = ["Reading your prompt…", "Understanding requirements…", "Identifying important information…", "Preparing classification…"];
export const CLASSIFY_INTRO = "Look! I've organised the information into different categories. Let's go through them together.";
export const ANALYSIS_INTRO = "Now comes the interesting part! I'm going through the analysis to spot important patterns and findings. Let's see what we've got!";
export const ANALYSIS_DONE = "Ooh, I've found some interesting insights! Let me walk you through them.";
export const RESULTS_INTRO = "Yay! We've completed the process! Let's take a look at your results.";

const clip = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const eff = (p: Point): Status => (resolved(p) ? "confirmed" : p.status);
export const cats = (r: Result | null) => (r ? byCategory(r.points) : []);
const names = (ps: Point[], n = 3) => { const t = ps.slice(0, n).map((p) => p.title); return t.length > 2 ? `${t.slice(0, -1).join(", ")} and ${t[t.length - 1]}` : t.join(" and "); };

export function counts(r: Result | null) {
  const all = cats(r);
  return { all, confirmed: all.filter((p) => eff(p) === "confirmed"), unclear: all.filter((p) => eff(p) === "unclear"), missing: all.filter((p) => eff(p) === "missing") };
}

/** What Scout understood, from the real analysis result. */
export function understood(r: Result, source: string): string {
  const c = counts(r);
  const words = source.trim().split(/\s+/).filter(Boolean).length;
  const bits = [`Aha! I've read your ${words}-word request and sorted it into ${c.all.length} categories: ${c.confirmed.length} confirmed, ${c.unclear.length} unclear and ${c.missing.length} missing.`];
  if (r.mode === "rules") bits.push("Heads up: the AI wasn't available, so I used basic keyword rules and I may have missed things.");
  const hi = c.all.filter((p) => eff(p) !== "confirmed" && p.risk === "High");
  if (hi.length) bits.push(`The riskiest gaps are ${names(hi)}.`);
  return bits.join(" ");
}

export function explainPoint(p: Point): string {
  const st = eff(p);
  const q = p.quotes[0] ? clip(p.quotes[0], 80) : "";
  const parts: string[] = [];
  if (p.answer?.trim() && p.status !== "confirmed") parts.push(`${p.title} is settled because you added: “${clip(p.answer.trim(), 80)}”.`);
  else if (st === "confirmed") parts.push(`${p.title} is confirmed. The client wrote “${q}” and the checker found those exact words in their message.`);
  else if (st === "unclear") parts.push(`${p.title} is unclear. The client said “${q}”, but that's too vague to price or build from.`);
  else parts.push(`${p.title} is missing. The client never mentioned it, so it stays To be confirmed rather than guessed.`);
  if (st !== "confirmed") parts.push(`It's ${p.risk} risk${p.risk_factors?.length ? ` because ${p.risk_factors.slice(0, 2).join(" and ").toLowerCase()}` : ""}.`);
  if (st !== "confirmed" && p.question) parts.push(`Worth asking: ${clip(p.question, 120)}`);
  return parts.join(" ");
}

export interface Finding { title: string; text: string }
export function findings(r: Result | null): Finding[] {
  const p = r?.risk_profile;
  if (!p) return [];
  return [
    ...p.top_blockers.slice(0, 4).map((b) => ({ title: b.title, text: `${b.title} is a ${b.risk} risk blocker that's still ${b.status}. ${b.question ? `Ask the client: ${clip(b.question, 120)}` : "It needs a decision before you quote."}` })),
    ...p.compound_risks.slice(0, 3).map((c) => ({ title: c.title, text: `${c.title}. ${clip(c.detail, 160)} ${clip(c.action, 100)}` })),
  ];
}

export function groupSummary(r: Result | null): string {
  const c = counts(r);
  if (!c.all.length) return "There's nothing to classify yet. Analyse a request first.";
  const ask = c.all.filter((p) => eff(p) !== "confirmed" && p.risk === "High");
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  return `Each card is one thing a quote depends on. ${n(c.confirmed.length, "is", "are")} confirmed with the client's own words, ${n(c.unclear.length, "is", "are")} vague and ${n(c.missing.length, "was", "were")} never mentioned. ${ask.length ? `Start with ${names(ask)}: those are high risk. ` : ""}Tap a card and I'll explain it.`;
}

export function boardSummary(r: Result | null): string {
  const p = r?.risk_profile; const c = counts(r);
  if (!p) return `The Risk board scores every open category. ${c.all.filter((x) => eff(x) !== "confirmed").length} are still open.`;
  return `Quote readiness is ${readinessOf(c.all, p)}% and the risk index is ${p.total_risk_score} out of 100. The verdict is “${p.quote_confidence}”. ${p.counts.high} high-risk items are still open.`;
}

export function radarSummary(r: Result | null): string {
  const d = r?.radar;
  if (!d) return "The radar checks what the client forgot to say. It hasn't loaded yet.";
  if (!d.type) return "I couldn't tell what kind of project this is, so the radar has no checklist to compare against. It's worth asking the client first.";
  const miss = d.items.filter((i) => !i.present);
  const sample = miss.slice(0, 2).map((m) => m.label).join(" and ");
  return `This looks like a ${d.label.toLowerCase()} project. Omission risk is ${d.alert.toLowerCase()}: ${miss.length} of ${d.items.length} checks aren't mentioned${sample ? `, like ${sample}` : ""}.`;
}

export function resultsSummary(r: Result | null, history: number): string {
  if (!r) return `The Dashboard keeps your ${history} saved ${history === 1 ? "brief" : "briefs"}. Analyse a request and it appears here.`;
  const c = counts(r); const p = r.risk_profile;
  return `Your latest brief is ${readinessOf(c.all, p)}% ready${p ? ` with the verdict “${p.quote_confidence}”` : ""}. ${c.confirmed.length} of ${c.all.length} categories are confirmed. When you're happy, open Evidence and press Export PDF for a client-ready summary.`;
}

export const SCREEN_EXPLAIN: Record<Screen, string> = {
  landing: "BriefReady turns a messy client message into a brief where every fact is checked against the client's own words. Paste a request below to begin.",
  evidence: "", board: "", radar: "", dashboard: "",
  worlds: "Two worlds shows how the same words could become two very different projects. Each fork is a decision the client hasn't made yet. Pick one and the brief updates.",
  compare: "This is where you paste the client's reply. I compare it with the first message and show which open questions it settles and which it leaves open.",
};

export function nextStep(c: Ctx): string {
  switch (c.screen) {
    case "landing": return c.source ? "Press Analyse request and I'll read it." : "Pick a sample or paste a client message, then press Analyse request.";
    case "worlds": return "Answer the forks, then open Evidence to review each category.";
    case "evidence": return "Check the high-risk cards first, add the client's answers, then open the Risk board.";
    case "board": return "Clear the top blockers, then try Radar to see what the client forgot to mention.";
    case "radar": return "Open Client reply to see which questions a follow-up message settles.";
    case "compare": return "When the open items are settled, go back to Evidence and press Export PDF.";
    case "dashboard": return "Open a saved brief to keep working, or start a New request.";
  }
}

/** Compact, bounded snapshot sent with a typed question. Contains only what is on screen. */
export function apiContext(c: Ctx) {
  const all = cats(c.result); const p = c.result?.risk_profile;
  const active = all.find((x) => x.id === c.activeId);
  return {
    screen: c.screen, stage: stageOf(c), ai_mode: c.result?.mode ?? null,
    request: c.source.slice(0, 1500),
    selected_category: active ? { title: active.title, status: eff(active), risk: active.risk, quotes: active.quotes.slice(0, 2), question: active.question, note: active.note } : null,
    categories: all.map((x) => ({ title: x.title, status: eff(x), risk: x.risk, quote: x.quotes[0] ? clip(x.quotes[0], 80) : null, question: x.question, answer: x.answer ? clip(x.answer, 80) : null })),
    risk: p ? { readiness: p.readiness_score, index: p.total_risk_score, verdict: p.quote_confidence, blockers: p.top_blockers.slice(0, 4).map((b) => b.title), alerts: p.compound_risks.slice(0, 3).map((x) => x.title) } : null,
    radar: c.result?.radar ? { type: c.result.radar.label, alert: c.result.radar.alert, missing: c.result.radar.items.filter((i) => !i.present).slice(0, 6).map((i) => i.label) } : null,
  };
}

/** Clearly labelled fallback for when no AI backend answers: it only re-states what is on screen. */
export function localAnswer(q: string, c: Ctx, findingIdx = 0): { text: string; understood: boolean } {
  const s = q.toLowerCase();
  const all = cats(c.result);
  const active = all.find((x) => x.id === c.activeId);
  if (/\b(next|then|after|what now|what should i do)\b/.test(s)) return { text: nextStep(c), understood: true };
  if (/\b(why|classif|categor|here|table|card)\b/.test(s) && active) return { text: explainPoint(active), understood: true };
  if (/\b(why|classif|categor|table|card)\b/.test(s) && c.result) return { text: groupSummary(c.result), understood: true };
  if (/\b(result|score|ready|readiness|verdict|confidence|summary)\b/.test(s)) return { text: c.screen === "dashboard" ? resultsSummary(c.result, c.historyCount) : boardSummary(c.result), understood: !!c.result };
  if (/\b(risk|blocker|finding|insight|problem)\b/.test(s)) { const f = findings(c.result); return f.length ? { text: f[findingIdx % f.length].text, understood: true } : { text: boardSummary(c.result), understood: !!c.result }; }
  if (/\b(radar|omission|forgot|missing)\b/.test(s) && c.result) return { text: radarSummary(c.result), understood: true };
  if (/\b(mean|explain|what is|what's|this|step)\b/.test(s)) return { text: explainScreen(c, findingIdx), understood: true };
  return { text: "I can only explain what's on screen when no AI is connected. Try “explain this”, “why is this classified here?” or “what happens next?”.", understood: false };
}

export function explainScreen(c: Ctx, findingIdx = 0): string {
  const act = cats(c.result).find((x) => x.id === c.activeId);
  switch (c.screen) {
    case "landing": return SCREEN_EXPLAIN.landing;
    case "evidence": return act ? explainPoint(act) : groupSummary(c.result);
    case "worlds": return SCREEN_EXPLAIN.worlds;
    case "board": { const f = findings(c.result); return f.length ? f[findingIdx % f.length].text : boardSummary(c.result); }
    case "radar": return radarSummary(c.result);
    case "compare": return SCREEN_EXPLAIN.compare;
    case "dashboard": return resultsSummary(c.result, c.historyCount);
  }
}
