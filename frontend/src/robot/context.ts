import type { Point, Result } from "../model";

export type Screen = "landing" | "dashboard" | "worlds" | "evidence" | "board" | "compare" | "radar";
export type Section = "dashboard" | "input" | "classification" | "analysis" | "results";

export interface Workflow {
  screen: Screen; busy: boolean; slow: boolean; error: string; saved: boolean;
  /** The prompt sent for analysis, the text in the box, and the analysed request. */
  submitted: string; text: string; source: string;
  points: Point[]; ready: number; result: Result | null;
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
