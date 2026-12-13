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
  /** One per line, when the robot should move along with what it says. */
  spots?: Spot[];
  /** Pressing Next here runs a saved sample, because the later stops need a brief to point at. */
  demo?: boolean;
}

/** Where the robot floats to while it says a line. */
export interface Spot {
  sel: string;
  /** "above" sits on top of the element; otherwise it sits beside it (or beside `within`). */
  side?: "above" | "between"; within?: string;
  /** Also click it, so the page reacts as it would to the user. */
  tap?: boolean;
}

export const STEPS = [
  ["01", "Paste", "Drop in the client's message exactly as it arrived."],
  ["02", "Verify", "Every quote is checked in code against the original words."],
  ["03", "Expose", "Vague wording and missing decisions are ranked by risk."],
  ["04", "Settle", "Add the client's answers, then copy a brief with nothing invented."],
];
export const RISKS: Record<string, string> = {
  modern: "Whose idea of modern?",
  quickly: "Next week or next quarter?",
  nice: "Nice cannot be tested.",
  simple: "One page or ten?",
  "some photos and text later": "Who supplies it, and when?",
};
export const PHASES = [
  ["Scan", "The lens reads every word of the client message."],
  ["Flag", "Unclear and never-mentioned items get marked."],
  ["Ask", "A private link asks the client only what is missing."],
  ["Confirm", "Replies are verified word for word and readiness climbs."],
  ["Watch", "A later message is checked for deadline, page and scope creep."],
];

type Narrated = { lines: string[]; spots: Spot[] };
export const STEPS_TALK: Narrated = {
  lines: ["Here is how it works, in four steps.", ...STEPS.map(([, title, text]) => `${title}. ${text}`)],
  spots: [{ sel: ".steps", side: "above" }, ...STEPS.map((_, i): Spot => ({ sel: `.step:nth-child(${i + 1})`, side: "above" }))],
};
export const XRAY_TALK: Narrated = {
  lines: ["One friendly message, five hidden risks.", ...Object.entries(RISKS).map(([word, why]) => `“${word}”. ${why}`)],
  spots: [{ sel: ".xray" }, ...Object.keys(RISKS).map((_, i): Spot => ({ sel: `.xray .risky:nth-of-type(${i + 1})`, within: ".xray", tap: true }))],
};
export const phaseTalk = (i: number): Narrated => ({
  lines: [`${PHASES[i][0]}. ${PHASES[i][1]}`], spots: [{ sel: `.st-rail .st-node:nth-of-type(${i + 1})`, side: "between" }],
});

const open = (w: Workflow) => w.points.filter((p) => !resolved(p));
const count = (w: Workflow, status: string) => open(w).filter((p) => p.status === status).length;

const STOPS: Stop[] = [
  { id: "loop", screen: "landing", target: ".station", title: "Scan to watch", pose: "greeting",
    lines: () => PHASES.map(([title, text]) => `${title}. ${text}`),
    spots: PHASES.map((_, i): Spot => ({ sel: `.st-rail .st-node:nth-of-type(${i + 1})`, side: "between", tap: true })) },
  { id: "xray", screen: "landing", target: ".xray", title: "Hidden risks", pose: "explaining",
    lines: () => XRAY_TALK.lines, spots: XRAY_TALK.spots },
  { id: "idea", screen: "landing", target: ".steps", title: "How it works", pose: "explaining",
    lines: () => STEPS_TALK.lines, spots: STEPS_TALK.spots },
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
  { id: "proof", screen: "evidence", target: ".panel.proof", title: "Try to fool it", pose: "confused",
    lines: () => ["Think I would make something up?", "Type words the client never said and watch them get rejected."] },
  { id: "board", screen: "board", target: ".kpis", title: "Risk board", pose: "processing",
    lines: (w) => ["This board ranks what could cost you.", w.alerts.length ? `I found ${w.alerts.length} combined ${w.alerts.length === 1 ? "risk" : "risks"}.` : "No combined risks here."] },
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
