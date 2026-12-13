import { resolved } from "../model";
import type { Screen, Workflow } from "./context";
import type { RobotState } from "./states";

/**
 * The guided tour. Each stop names a screen, the real element to light up and what the robot says there.
 * Wording is fixed and the only variables are numbers and titles from the verified result.
 */
export interface Stop {
  id: string; screen: Screen; target: string; title: string; pose: RobotState;
  lines: (w: Workflow) => string[];
  /** Pressing Next here runs a saved sample, because the later stops need a brief to point at. */
  demo?: boolean;
}

const open = (w: Workflow) => w.points.filter((p) => !resolved(p));
const count = (w: Workflow, status: string) => open(w).filter((p) => p.status === status).length;

/** The categories in each state, named as the 3D boxes are labelled: "Visual style", "Technical constraints" and so on. */
export function boxNames(w: Workflow, status: "confirmed" | "unclear" | "missing"): string[] {
  const titles = [...new Set(w.points.filter((p) => (resolved(p) ? "confirmed" : p.status) === status).map((p) => p.title))];
  return titles;
}
const said = (names: string[]) => (names.length > 4 ? `${names.slice(0, 4).join(", ")} and ${names.length - 4} more` : names.join(", "));

const STOPS: Stop[] = [
  { id: "idea", screen: "landing", target: ".steps", title: "How it works", pose: "greeting",
    lines: () => ["Hi, I'm Scout. Let me show you around.", "Every quote is checked against the client's own words."] },
  { id: "paste", screen: "landing", target: ".composer .panel", title: "Paste the request", pose: "explaining",
    lines: () => ["Your client's message goes here.", "Paste it, type it, or dictate it."] },
  { id: "run", screen: "landing", target: ".composer .primary", title: "Analyse", pose: "happy", demo: true,
    lines: () => ["This button does the reading.", "Press Next and I'll run a sample for you."] },
  { id: "worlds", screen: "worlds", target: "main", title: "Two worlds", pose: "thinking",
    lines: () => ["The same words can mean two different projects.", "Each fork is a decision the client has not made."] },
  { id: "ready", screen: "evidence", target: ".meter", title: "Quote readiness", pose: "explaining",
    lines: (w) => [`You are ${w.ready}% ready to quote.`, `${w.points.length - open(w).length} confirmed, ${count(w, "unclear")} unclear, ${count(w, "missing")} missing.`] },
  { id: "source", screen: "evidence", target: ".source", title: "The evidence", pose: "reading",
    lines: () => ["These highlights are the client's exact words.", "Nothing here was rewritten or invented."] },
  { id: "cards", screen: "evidence", target: '[data-stage="classification"]', title: "What to ask", pose: "explaining",
    lines: (w) => {
      const first = open(w).find((p) => p.risk === "High");
      return ["Each card is one thing your quote depends on.", first ? `Start with ${first.title}: it is high risk.` : "No high-risk gaps are open."];
    } },
  { id: "boxes", screen: "evidence", target: ".panel.flush", title: "The boxes", pose: "explaining",
    lines: (w) => {
      const [ok, unclear, missing] = [boxNames(w, "confirmed"), boxNames(w, "unclear"), boxNames(w, "missing")];
      return [
        "These boxes are the most important part. Each one is a thing your quote depends on.",
        ok.length ? `Solid green boxes are settled: ${said(ok)}.` : "No box is solid yet, so nothing is settled.",
        unclear.length ? `Glass boxes are unclear: ${said(unclear)}.` : "No box is unclear.",
        missing.length ? `Hollow outlines were never mentioned: ${said(missing)}. Ask about these first.` : "Nothing is missing.",
        "Click any box and I'll explain it.",
      ];
    } },
  { id: "proof", screen: "evidence", target: ".panel.proof", title: "Try to fool it", pose: "confused",
    lines: () => ["Think I would make something up?", "Type words the client never said and watch them get rejected."] },
  { id: "board", screen: "board", target: ".kpis", title: "Risk board", pose: "processing",
    lines: (w) => ["This board ranks what could cost you.", w.alerts.length ? `I found ${w.alerts.length} combined ${w.alerts.length === 1 ? "risk" : "risks"}.` : "No combined risks here."] },
  { id: "link", screen: "compare", target: ".panel.share", title: "Client confirmation link", pose: "happy",
    lines: () => [
      "This is the client confirmation link.",
      "Press Create client link to get a private link that works for seven days.",
      "The client answers your ranked questions in their own words.",
      "Press Check replies to see what is answered and what is still open.",
    ] },
  { id: "reply", screen: "compare", target: "main", title: "Client reply", pose: "explaining",
    lines: () => ["Paste the client's answer here.", "I show which open points it really settles."] },
  { id: "radar", screen: "radar", target: ".radar-top", title: "Radar", pose: "thinking",
    lines: () => ["Radar lists what the client forgot to mention.", "Ask about these before they become free work."] },
  { id: "done", screen: "evidence", target: '[data-stage="results"]', title: "Send it", pose: "celebrating",
    lines: () => ["Copy the brief or export a PDF. That's the tour!", "Click me any time to ask about this brief."] },
];

/** The stops that make sense right now: the request-box stops only exist before there is a brief. */
export const stopsFor = (hasBrief: boolean, hasWorlds: boolean): Stop[] =>
  STOPS.filter((s) => (s.screen === "landing" ? !hasBrief : true) && (s.id !== "worlds" || !hasBrief || hasWorlds));
