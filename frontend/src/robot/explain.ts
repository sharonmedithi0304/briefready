/**
 * What the robot says about the real brief. Every sentence is built from the analysis the app is showing:
 * no AI is used here, and nothing is filled in that the data does not contain.
 */
import { byCategory, clientFollowUp, resolved, type Point } from "../model";
import type { Section, Workflow } from "./context";

/** Screens with their own server calls report real progress to the companion with this. */
export interface Work { key: string; busy?: boolean; failed?: boolean; lines?: string[] }
export const report = (work: Work) => dispatchEvent(new CustomEvent<Work>("br-work", { detail: work }));

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const clip = (s: string, max: number) => {
  const flat = s.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max).replace(/\s+\S*$/, "")}…`;
};
const quoted = (p: Point) => p.quotes.map((q) => `“${clip(q, 60)}”`).join(" and ");
export const list = (items: string[], max = 4) => {
  const unique = [...new Set(items)];
  const shown = unique.length > max ? [...unique.slice(0, max), `${unique.length - max} more`] : unique;
  return shown.length < 2 ? shown.join("") : `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
};
const statusOf = (p: Point) => (resolved(p) ? "confirmed" : p.status);
const openPoints = (w: Workflow) => w.points.filter((p) => !resolved(p));
const highOpen = (w: Workflow) => openPoints(w).filter((p) => p.risk === "High");
const highLine = (w: Workflow) => {
  const high = highOpen(w);
  return high.length ? `${n(high.length, "high-risk gap is", "high-risk gaps are")} open: ${list(high.map((p) => p.title))}.` : "No high-risk gaps are open.";
};
const readyLine = (w: Workflow) => {
  const verdict = w.result?.risk_profile?.quote_confidence;
  return `It is ${w.ready}% ready to quote${verdict ? `. Verdict: ${verdict}` : ""}.`;
};

const MEANING: Record<string, string> = {
  deliverables: "what you hand over", scope: "how many pages or screens", features: "what it has to do",
  deadline: "when it is due", budget: "what the client will pay", content: "who supplies the text and images",
  definition_of_done: "how you both know it is finished", responsibilities: "who does what",
  visual_style: "how it should look", constraints: "limits you must respect",
};

export const reading = (submitted: string) => ["Let me read your message.", `It says: “${clip(submitted, 140)}”`];
export const WAITING = ["I've sent it to be checked. Waiting for the answer."];
export const SLOW = ["The server is taking longer than usual. It may be waking up, so I'm still waiting."];

/** Why one point sits where it does. */
export function explainPoint(p: Point, withMeaning = false): string[] {
  const lines = withMeaning && MEANING[p.category] ? [`${p.title} is about ${MEANING[p.category]}.`] : [];
  if (p.answer?.trim()) return [...lines, `${p.title} is settled because you added the answer: “${clip(p.answer, 100)}”.`];
  if (p.status === "confirmed") return [...lines, `${p.title} is Confirmed because the client wrote ${quoted(p)}.`];
  if (p.status === "unclear") lines.push(`${p.title} is Unclear. The client wrote ${quoted(p)}, but that is not specific enough.`);
  else lines.push(p.asked ? `${p.title} is Missing. The client asked “${clip(p.asked, 60)}” but never settles it.` : `${p.title} is Missing. The request never settles it.`);
  if (p.note && p.status === "unclear") lines.push(p.note);
  lines.push(`It is ${p.risk} risk.${p.question ? ` Ask: ${p.question}` : ""}`);
  return lines;
}

/** One sentence per point, so every category on screen gets its reason. */
function eachPoint(points: Point[]): string[] {
  return points.map((p) =>
    p.answer?.trim() ? `${p.title}: settled by your answer.`
      : p.status === "confirmed" ? `${p.title}: confirmed, the client wrote ${quoted(p)}.`
        : p.status === "unclear" ? `${p.title}: unclear, ${quoted(p)} is too vague.`
          : `${p.title}: missing, the request never settles it.`);
}

/** The finished analysis of the request, told once processing has really ended. */
export function findings(w: Workflow): string[] {
  const of = (status: string) => w.points.filter((p) => statusOf(p) === status);
  const confirmed = of("confirmed"), unclear = of("unclear"), missing = of("missing");
  const lines = ["All done! I've checked your request."];
  if (w.saved) lines.push("This sample's analysis was saved earlier, so it loaded straight away.");
  if (w.result?.mode === "rules") lines.push("AI wasn't used this time. Keyword rules did the sorting, so double-check it.");
  lines.push(confirmed.length ? `Confirmed: ${list(confirmed.map((p) => (p.quotes.length ? `${p.title} (${quoted(p)})` : p.title)), 3)}.` : "Nothing is confirmed yet.");
  if (unclear.length) lines.push(`Unclear: ${list(unclear.map((p) => (p.quotes.length ? `${p.title} (${quoted(p)})` : p.title)), 3)}.`);
  if (missing.length) lines.push(`Missing: ${list(missing.map((p) => p.title))}.`);
  lines.push(readyLine(w), highLine(w));
  const alert = w.result?.risk_profile?.compound_risks[0];
  if (alert) lines.push(`Also note this alert: ${alert.title}.`);
  return lines;
}

const SCORING = "Each open point is scored from 3 to 9 on scope impact, how hard it is to check, and effect on price.";

function process(w: Workflow): string {
  if (w.saved) return "This sample was analysed earlier. Each confirmed item still has to match the client's own words.";
  return `${w.result?.mode === "rules" ? "Keyword rules" : "AI"} suggested quotes, and any quote not found word for word was thrown away.`;
}

function important(w: Workflow): string[] {
  const lines = [highLine(w)];
  w.result?.risk_profile?.compound_risks.slice(0, 2).forEach((a) => lines.push(`${a.title}. ${a.action}`));
  const absent = w.result?.radar?.items.filter((i) => !i.present && i.severity === "High") ?? [];
  if (absent.length) lines.push(`Never mentioned by the client: ${list(absent.map((i) => i.label))}.`);
  if (w.result?.unclaimed.length) lines.push(`${n(w.result.unclaimed.length, "sentence isn't", "sentences aren't")} covered by any point, so read ${w.result.unclaimed.length === 1 ? "it" : "them"} yourself.`);
  if (w.result?.discarded.length) lines.push(`I threw away ${n(w.result.discarded.length, "suggestion")} that failed the checks.`);
  return lines;
}

/** The "Explain this" action for a whole section. */
export function explain(section: Section, w: Workflow): string[] {
  if (w.busy) return [...reading(w.submitted), ...(w.slow ? SLOW : WAITING)];
  if (section === "input") return [
    "Paste the client's message exactly as it arrived, or pick a sample.",
    "Then press Analyse request.",
    w.text.trim().length < 10 ? "I need at least 10 characters to work with." : "Your message is long enough to analyse.",
  ];
  if (!w.points.length) return ["There is no analysed brief yet.", "Pick a sample or paste a request to start."];
  if (section === "dashboard") return [`The active request says: “${clip(w.source, 100)}”`, readyLine(w), highLine(w)];
  if (section === "classification") return ["Confirmed means the client's words back it up. Unclear is too vague. Missing was never settled.", ...eachPoint(w.points)];
  if (section === "results") return w.screen === "compare"
    ? ["Send the client your questions, or paste their reply here.", "Comparing shows what the reply settles and what it newly raises.", readyLine(w)]
    : explainPanel("output", w);
  const intro = w.screen === "worlds" ? "Two worlds shows how the same words can mean different projects."
    : w.screen === "radar" ? "The radar lists what this kind of project usually needs." : process(w);
  return [intro, ...(w.screen === "board" ? [SCORING] : []), ...important(w)];
}

/** The part of the screen the person selected. `key` comes from its data-explain attribute. */
export function explainPanel(key: string, w: Workflow): string[] {
  const [kind, arg] = key.split(":");
  const points = w.points, profile = w.result?.risk_profile, radar = w.result?.radar;
  const categories = byCategory(points);
  const open = categories.filter((p) => !resolved(p));
  if (!points.length) return ["There is no analysed brief yet."];
  switch (kind) {
    case "card": case "bar": {
      const p = points.find((x) => x.id === arg);
      if (!p) return [];
      return [...explainPoint(p, true), ...(p.risk_factors?.length && !resolved(p) ? [`Flagged for: ${list(p.risk_factors, 3)}.`] : [])];
    }
    case "group": {
      const items = points.filter((p) => arg === "confirmed" ? p.status === "confirmed" : p.status !== "confirmed" && (p.risk === "High") === (arg === "high"));
      const intro = arg === "high" ? "Ask before quoting: these gaps are high risk." : arg === "later" ? "Can wait until kickoff: still open, but lower risk." : "Confirmed by the request: each one is backed by the client's words.";
      return [intro, ...eachPoint(items)];
    }
    case "meter": return [readyLine(w), "Readiness is the share of points settled, with high-risk ones counting more.",
      ...(profile ? [`The risk index is ${profile.total_risk_score} out of 100. Higher means riskier to quote.`] : [])];
    case "alerts": return profile?.compound_risks.length
      ? ["These alerts come from gaps that are dangerous together.", ...profile.compound_risks.map((a) => `${a.title}. ${a.detail} ${a.action}`)]
      : ["There are no combined-risk alerts."];
    case "source": return ["This is the client's message, word for word. Highlights show the quotes used.",
      w.result?.unclaimed.length ? `${n(w.result.unclaimed.length, "sentence is", "sentences are")} not covered by any point.` : "Every sentence is covered by a point."];
    case "proof": return ["Type any claim and it is checked against the client's words.",
      w.result?.discarded.length ? `${n(w.result.discarded.length, "suggestion was", "suggestions were")} discarded in this analysis.` : "No suggestions were discarded in this analysis."];
    case "map": return ["Each block is a category. Solid is settled, glass is unclear, and outline is missing.", highLine(w)];
    case "output": {
      const unsettled = points.filter((p) => !resolved(p));
      if (arg === "Checklist") return ["The Checklist covers deliverables and features.", "Anything not settled is marked To be confirmed."];
      if (arg === "Questions") return [`Questions turns ${n(unsettled.length, "open point")} into things to ask.`,
        ...[...new Set(highOpen(w).map((p) => p.question).filter(Boolean))].slice(0, 2).map((q) => `Ask first: ${q}`)];
      return ["Brief, Checklist and Questions are three views of the same points.",
        unsettled.length ? `${n(unsettled.length, "point is", "points are")} still to be confirmed.` : "Every point is settled.", readyLine(w)];
    }
    case "kpi": {
      if (arg === "Settled") { const done = categories.filter(resolved); return [`${n(done.length, "category is", "categories are")} settled${done.length ? `: ${list(done.map((p) => p.title))}` : ""}.`]; }
      const here = open.filter((p) => p.risk === arg);
      return [`${n(here.length, `open ${arg}-risk category`, `open ${arg}-risk categories`)}${here.length ? `: ${list(here.map((p) => p.title))}` : ""}.`];
    }
    case "gauge": return arg === "risk"
      ? [profile ? `The risk index is ${profile.total_risk_score} out of 100.` : "The risk index estimates how risky the open points are.", "It adds up open point scores and combined-risk alerts. Lower is better."]
      : [readyLine(w), "It is the share of points settled, with high-risk ones counting more.",
        ...(w.result?.unclaimed.length ? ["Sentences not covered by any point lower it a little."] : [])];
    case "matrix": return ["The matrix places open categories by scope impact, going up, and pricing dependency, going right.",
      "The top right corner hurts your quote most.", highLine(w)];
    case "donut": return [`${n(categories.filter((p) => statusOf(p) === "confirmed").length, "category is", "categories are")} confirmed, ${categories.filter((p) => statusOf(p) === "unclear").length} unclear and ${categories.filter((p) => statusOf(p) === "missing").length} missing.`];
    case "blockers": return ["Clear these first.", ...(profile?.top_blockers.slice(0, 4).map((b, i) => `${i + 1}. ${b.title}: ${b.question ?? "needs a decision"}`) ?? [])];
    case "bars": return ["Longer bars are riskier. Green ones are settled.", SCORING,
      ...[...open].sort((a, b) => (b.risk_score ?? 0) - (a.risk_score ?? 0)).slice(0, 3).map((p) => `${p.title}: ${p.risk} risk${p.risk_score ? `, ${p.risk_score} out of 9` : ""}.`)];
    case "radar-type": return !radar?.type ? ["The radar could not tell what kind of project this is."]
      : [`This looks like: ${radar.label}. Confidence: ${radar.confidence}.`, `Omission risk is ${radar.alert}.`];
    case "radar-missing": { const absent = radar?.items.filter((i) => !i.present) ?? [];
      return absent.length ? [`The client never mentioned ${n(absent.length, "item")}.`, ...absent.slice(0, 5).map((i) => `${i.label}, ${i.severity}. ${i.question}`)] : ["Nothing on the checklist is missing."]; }
    case "radar-covered": { const present = radar?.items.filter((i) => i.present) ?? [];
      return present.length ? ["These were mentioned, though not necessarily fully defined.", ...present.slice(0, 5).map((i) => `${i.label}: “${clip(i.evidence ?? "", 60)}”`)] : ["The request covers none of the checks yet."]; }
    case "cmp-original": return ["This is the original request.", readyLine(w)];
    case "cmp-reply": return ["Put the client's reply here, then press Compare."];
    case "cmp-changes": return ["This shows what the reply resolved and what it newly flagged.", "Run Compare to fill it in."];
    case "share": return ["The client link asks your open questions and brings the answers back here."];
    case "versions": return ["Version history compares a later client message with the latest version.", "It flags budget, deadline and feature changes."];
    case "worlds": return ["The two sides are illustrations, not requirements.", "Nothing enters the brief until you choose an answer."];
    case "dash-verdict": return [readyLine(w), highLine(w)];
    case "dash-kpis": return ["These numbers summarise every brief in your history on this browser."];
    case "dash-readiness": return ["Each tile is one category of the active brief.", ...eachPoint(categories)];
    case "dash-followup": return ["This message contains only your unsettled questions.", ...clientFollowUp(points).split("\n").filter((l) => /^\d+\./.test(l)).slice(0, 3)];
    case "dash-history": return ["These are the briefs checked on this browser. Open one to make it active."];
    case "dash-quick": return ["Paste a request here to check it without leaving the dashboard."];
    default: return [];
  }
}

const ABOUT: [string, RegExp][] = [
  ["budget", /\b(budget|price|cost|money|pay|payment|rate|fee)s?\b/], ["deadline", /\b(deadline|due|date|timeline|launch|when)\b/],
  ["scope", /\b(page|screen|scope|size)s?\b/], ["features", /\bfeatures?\b|\bfunction/], ["content", /\b(content|photo|image|text|copy|logo)s?\b/],
  ["visual_style", /\b(style|design|colou?r|look|theme)s?\b/], ["definition_of_done", /\b(done|finish(ed)?|acceptance|sign.?off)\b/],
  ["responsibilities", /\b(responsib\w*|who)\b/], ["constraints", /\b(constraint|limit|platform|hosting)s?\b/], ["deliverables", /\bdeliver\w*/],
];

/** Answers a typed question from the brief's data alone. Returns null when the data does not cover it. */
export function answerFromData(question: string, w: Workflow): string[] | null {
  const q = question.toLowerCase();
  if (/\b(ready|safe|readiness|can i quote|should i quote)\b/.test(q)) return [readyLine(w), highLine(w)];
  const categories = ABOUT.filter(([, re]) => re.test(q)).map(([id]) => id);
  if (categories.length) {
    const hits = w.points.filter((p) => categories.includes(p.category));
    return hits.length ? hits.slice(0, 3).flatMap((p) => explainPoint(p)) : ["The analysis has no point about that, so I can't say."];
  }
  for (const status of ["missing", "unclear", "confirmed"] as const) if (q.includes(status)) {
    const hits = w.points.filter((p) => statusOf(p) === status);
    return hits.length ? eachPoint(hits) : [`Nothing is ${status}.`];
  }
  if (/\b(ask|questions?|client|follow)\b/.test(q)) {
    const asks = [...new Set(openPoints(w).sort((a, b) => Number(b.risk === "High") - Number(a.risk === "High")).map((p) => p.question).filter((x): x is string => !!x))];
    return asks.length ? [`Start with these: ${asks.length > 3 ? "the top three of " + asks.length : ""}`.replace(/: $/, "."), ...asks.slice(0, 3)] : ["No open questions."];
  }
  if (/\b(risks?|important|blockers?|worry|problems?|findings?|watch)\b/.test(q)) return important(w);
  if (/\b(summar\w*|overview|results?|request|about)\b/.test(q)) return findings(w).slice(1);
  return null;
}
