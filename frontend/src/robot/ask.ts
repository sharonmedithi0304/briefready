import { resolved, type Point } from "../model";
import type { Workflow } from "./context";

/**
 * Answers questions about the brief on screen. Everything is assembled from the verified result
 * (status, quotes with their character spans, risk, readiness). There is no AI and no network call,
 * so it answers instantly and can never state something the engine did not verify.
 */
export interface Cite { quote: string; at: string }
export interface Reply { lines: string[]; cites: Cite[]; copy?: string }

export const CHIPS = ["Why is readiness {r}%?", "What blocks a quote?", "What is missing?", "Show exact quotes", "What do I ask first?", "Draft reply to client"];

const KEYS: [string, string[]][] = [
  ["budget", ["budget", "price", "cost", "money", "payment", "rupee", "rs."]],
  ["deadline", ["deadline", "timeline", "launch date", "asap", "go live", "go-live"]],
  ["page", ["page", "screen"]],
  ["feature", ["feature", "function", "gallery", "contact form", " form"]],
  ["deliverable", ["deliverable", "output", "what will be delivered"]],
  ["done", ["definition of done", "sign off", "sign-off", "acceptance", "approval", "approve", " done"]],
  ["technical", ["tech ", "tech-", "technical", "stack", "framework", "hosting", "domain", "platform", "integration"]],
  ["content", ["content", "asset", "photo", "image", "logo"]],
  ["responsib", ["responsib", "owner", "maintenance", "approver"]],
  ["visual", ["visual", "style", "colour", "color", "theme", "branding"]],
];

const quoteOf = (p: Point): Cite | null => (p.quotes[0] && p.spans[0] ? { quote: p.quotes[0].slice(0, 60), at: `${p.spans[0][0]}–${p.spans[0][1]}` } : null);
const state = (p: Point) => (resolved(p) ? "confirmed" : p.status);
const rank = { High: 0, Medium: 1, Low: 2 } as Record<string, number>;
const openPoints = (w: Workflow) => w.points.filter((p) => !resolved(p)).sort((a, b) => (rank[a.risk] ?? 3) - (rank[b.risk] ?? 3));
const list = (items: string[]) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

function aboutPoint(p: Point): Reply {
  const st = state(p), cite = quoteOf(p), cites: Cite[] = cite && st !== "missing" ? [cite] : [];
  const lines: string[] = [];
  if (st === "missing") lines.push(`Not mentioned in the client's message. ${p.title} is flagged Missing, with 0 verified quotes.`);
  else if (st === "unclear") lines.push(`${p.title} is Unclear: ${cite ? `“${cite.quote}” is too vague to quote on.` : "the wording is too vague to quote on."}`);
  else lines.push(`${p.title} is Confirmed${p.answer ? ` by your answer: “${p.answer}”.` : cite ? `: the client wrote “${cite.quote}”.` : "."}`);
  if (!resolved(p)) {
    lines.push(`Risk: ${p.risk}${p.risk_factors?.length ? `. ${p.risk_factors.slice(0, 2).join("; ")}.` : "."}`);
    if (p.question) lines.push(`Ask: ${p.question}`);
  }
  return { lines, cites };
}

/** One risk alert or one brief point, by id, using only the engine's own wording and verified quotes. */
export function explainTarget(id: string, w: Workflow): { q: string; r: Reply } | null {
  const alert = w.alerts.find((a) => a.id === id);
  if (alert) {
    const cites = w.points.filter((p) => alert.categories.includes(p.category) && p.status !== "missing")
      .map(quoteOf).filter((c): c is Cite => !!c).slice(0, 3);
    return { q: `Explain: ${alert.title}`, r: { lines: [alert.detail, `Risk: ${alert.severity}.`, `Next step: ${alert.action}`], cites } };
  }
  const point = w.points.find((p) => p.id === id);
  return point ? { q: `Explain: ${point.title}`, r: aboutPoint(point) } : null;
}

export function answer(question: string, w: Workflow): Reply {
  const q = ` ${question.toLowerCase().replace(/[?!.]+$/g, "")} `;
  if (!w.points.length) return { lines: ["There is no analysed brief yet.", "Pick a sample or paste a request, then ask me about it."], cites: [] };
  const open = openPoints(w), high = open.filter((p) => p.risk === "High");
  const has = (...words: string[]) => words.some((x) => q.includes(x));

  if (has("draft", "reply to client", "write to", "message to client", "email")) {
    const top = open.filter((p) => p.question).slice(0, 3);
    if (!top.length) return { lines: ["Nothing is open, so there is nothing to ask the client."], cites: [] };
    const text = `Hi! Before I quote, could you confirm:\n${top.map((p, i) => `${i + 1}. ${p.question}`).join("\n")}\nThanks!`;
    return { lines: [`Here is a draft from your ${top.length} most important open questions.`, ...text.split("\n")], cites: [], copy: text };
  }
  if (has("ask first", "ask next", "what should i ask", "what do i ask", "first question", "which question")) {
    const p = open.find((x) => x.question);
    return p ? { lines: [`Start with ${p.title} (${p.risk} risk).`, `Ask: ${p.question}`], cites: [] } : { lines: ["Nothing is open, so there is no question to ask."], cites: [] };
  }
  for (const [key, words] of KEYS) {
    if (!has(...words)) continue;
    const p = w.points.find((x) => x.title.toLowerCase().includes(key));
    if (p) return aboutPoint(p);
  }
  if (has("readiness", "ready", "percent", "%", "score")) {
    return { lines: [`Readiness is ${w.ready}%. It rises as open points get settled.`, high.length ? `Open high-risk gaps: ${list(high.map((p) => p.title.toLowerCase()))}.` : "No high-risk gaps are open.", `${w.points.length - open.length} of ${w.points.length} points are confirmed.`], cites: [] };
  }
  if (has("block", "quote blind", "safe", "can i quote", "stopping", "risk")) {
    return high.length
      ? { lines: [`Not safe to quote yet: ${list(high.map((p) => p.title.toLowerCase()))} ${high.length === 1 ? "is" : "are"} open at High risk.`, "Settle those first, then readiness rises."], cites: [] }
      : { lines: ["No high-risk gaps are open.", `Readiness is ${w.ready}%.`], cites: [] };
  }
  if (has("missing", "never", "forgot", "left out")) {
    const m = open.filter((p) => p.status === "missing");
    return m.length ? { lines: [`The client never mentioned: ${list(m.map((p) => p.title.toLowerCase()))}.`, "Each one is a Missing item with 0 verified quotes."], cites: [] } : { lines: ["Nothing is flagged as missing."], cites: [] };
  }
  if (has("unclear", "vague", "hedg")) {
    const u = open.filter((p) => p.status === "unclear");
    const cites = u.map(quoteOf).filter((c): c is Cite => !!c);
    return u.length ? { lines: [`Unclear: ${list(u.map((p) => p.title.toLowerCase()))}.`, "The client's words are too vague to quote on."], cites } : { lines: ["Nothing is flagged as unclear."], cites: [] };
  }
  if (has("quote", "exact", "verified", "evidence", "proof", "confirmed")) {
    const c = w.points.filter((p) => state(p) === "confirmed");
    const cites = c.map(quoteOf).filter((x): x is Cite => !!x).slice(0, 4);
    return cites.length ? { lines: [`${c.length} points are confirmed. These quotes were checked in code against the client's text:`], cites } : { lines: ["No point has a verified quote yet."], cites: [] };
  }
  return { lines: ["I can only answer from this brief, and I can't find that in it.", "Try a category such as budget, deadline or scope, or ask what is missing."], cites: [] };
}
