import { resolved, type CompoundRisk, type Point, type Radar } from "../model";

export type Screen = "landing" | "dashboard" | "worlds" | "evidence" | "board" | "compare" | "radar";
export type Section = "dashboard" | "input" | "classification" | "analysis" | "results";

export interface Workflow {
  screen: Screen; busy: boolean; error: string; warning: string;
  text: string; source: string; points: Point[]; ready: number; alerts: CompoundRisk[]; radar?: Radar;
}

export const SECTION_NAMES: Record<Section, string> = {
  dashboard: "Dashboard", input: "Prompt input", classification: "Classification", analysis: "Analysis", results: "Results",
};

/** `focus` is the part of the Evidence screen last used, which shows both classification and results. */
export function sectionOf(w: Workflow, focus: "classification" | "results"): Section {
  if (w.busy) return "analysis";
  if (w.screen === "dashboard") return "dashboard";
  if (w.screen === "landing") return "input";
  if (w.screen === "compare") return "results";
  if (w.screen === "evidence") return focus;
  return "analysis";
}

export const INTROS: Record<Section, string> = {
  dashboard: "This is your dashboard. Press Explain this for a summary of the active brief.",
  input: "Paste a client message and I will keep you company while it is checked.",
  classification: "Each point is sorted as Confirmed, Unclear or Missing.",
  analysis: "Here we look at what could put your quote at risk.",
  results: "Here is what you can send, save or follow up on.",
};

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Fixed wording filled with the live numbers. No AI is involved. */
export function explain(section: Section, w: Workflow): string[] {
  const confirmed = w.points.filter(resolved).length;
  const unclear = w.points.filter((p) => !resolved(p) && p.status === "unclear").length;
  const missing = w.points.filter((p) => !resolved(p) && p.status === "missing").length;
  const high = w.points.filter((p) => !resolved(p) && p.risk === "High").map((p) => p.title.toLowerCase());
  const open = high.length ? `The high-risk gaps are ${high.join(", ")}.` : "No high-risk gaps are open.";
  if (w.busy) return ["I am waiting for the analysis of your request.", "Each quote gets checked against the client's own words."];
  if (section === "input") return [
    "Paste the client's message exactly as it arrived, or pick a sample.",
    "Then press Analyse request.",
    w.text.trim().length < 10 ? "I need at least 10 characters to work with." : "Your message is long enough to analyse.",
  ];
  if (!w.points.length) return ["There is no analysed brief yet.", "Pick a sample or paste a request to start."];
  if (section === "dashboard") return [`The active brief is ${w.ready}% ready to quote.`, open, "Your checked briefs are listed lower on this page."];
  if (section === "classification") return [
    `${n(confirmed, "point is", "points are")} confirmed, ${unclear} unclear and ${missing} missing.`,
    "Confirmed means the client's words back it up, or you added the answer.",
    open,
  ];
  if (section === "results") return w.screen === "compare"
    ? ["Paste the client's reply to see what it settles, or send them a private question link.", "Version history below flags changes to budget, deadline, size and features."]
    : ["Brief, Checklist and Questions are three views of the same points.", "Copy the text, or use Export PDF to save it.", `It is ${w.ready}% ready to quote.`];
  if (w.screen === "worlds") return ["Two worlds shows how the same words can mean different projects.", "Choose an answer for each fork to close the gap."];
  if (w.screen === "radar") {
    const gaps = w.radar?.items.filter((i) => !i.present) ?? [];
    return w.radar?.type
      ? [`This looks like: ${w.radar.label}.`, `${gaps.length} of ${w.radar.items.length} checks were never mentioned.`, "Each gap has a question ready to ask."]
      : ["The radar lists what this kind of project usually needs.", "Anything the client never mentioned is worth asking about."];
  }
  return ["The risk board places open points by scope and pricing impact.", open];
}
