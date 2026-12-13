import { resolved } from "../model";
import type { Workflow } from "./context";

/** Everything the robot says on its own. Short, friendly sentences filled with live numbers. */
export const SCRIPT = {
  welcome: ["Hi, I'm Scout, your BriefReady inspector.", "BriefReady checks every quote and invents nothing.", "Paste a client request, and see what was never said before you quote.", "Scroll down and I'll explain each step."],
  tour: ["Starting the tour.", "Scroll or click any time to take over."],
  input: ["Here's the request box.", "Paste your client's message, then press Analyse."],
  processing: ["New message. Reading every word now."],
  analysis: ["Let's peek at the risks.", "Open points show what could cost you."],
  results: ["Here are your results.", "Copy them, or send your client the open questions."],
  safe: ["This one looks safe to quote."],
  error: ["That did not work.", "Have a look at the message on screen."],
};

export function analysed(w: Workflow): string[] {
  const count = (status: string) => w.points.filter((p) => (resolved(p) ? "confirmed" : p.status) === status).length;
  const high = w.points.filter((p) => !resolved(p) && p.risk === "High").length;
  return [
    `Sorting done. ${count("confirmed")} confirmed, ${count("unclear")} unclear, ${count("missing")} missing.`,
    `Analysis complete. You're ${w.ready}% ready to quote.`,
    high ? `Watch out for ${high} high-risk ${high === 1 ? "gap" : "gaps"}.` : "No high-risk gaps are open.",
  ];
}

export const adopted = (w: Workflow) => ["Reply folded in.", `You're now ${w.ready}% ready to quote.`];
