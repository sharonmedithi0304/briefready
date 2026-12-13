import { resolved } from "../model";
import type { Screen, Workflow } from "./context";
import type { RobotState } from "./states";

/**
 * The guided tour. Each stop names a screen, the real element to light up and what the robot says there.
 * It spends most of its time on the three newest features: scope changes, the omission radar and the
 * client confirmation page. Wording is fixed; the only variables are values the engine verified.
 */
export interface Stop {
  id: string; screen: Screen; title: string; pose: RobotState;
  /** CSS selectors, best first. The first one on screen is lit. */
  target: string[];
  lines: (w: Workflow) => string[];
  /** One per line, when the robot should move along with what it says. */
  spots?: Spot[];
  /** Which of the three new features this stop belongs to. */
  feature?: 1 | 2 | 3;
  /** Event sent when the stop opens, so a panel can show its saved sample result. */
  enter?: string;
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

export const FEATURES = { 1: "Scope-change detection", 2: "Omission radar", 3: "Client confirmation page" } as const;

const open = (w: Workflow) => w.points.filter((p) => !resolved(p));
const count = (w: Workflow, status: string) => open(w).filter((p) => p.status === status).length;
const missed = (w: Workflow) => w.radar?.items.filter((i) => !i.present) ?? [];
const RADAR = [".radar-cols > section:first-child", ".radar > .alert", ".radar-top"];

const STOPS: Stop[] = [
  { id: "start", screen: "landing", target: [".crew-hero", ".hero"], title: "Start here", pose: "greeting",
    lines: () => ["Every quote verified. Nothing invented.", "Paste a messy client request.", "One lens checks every claim against the client's own words.", "It also shows what was never said, before you quote.",
      "Scroll, and the story builds: read, verify, sort, then a verdict."] },
  { id: "loop", screen: "landing", target: [".station"], title: "Scan to watch", pose: "greeting",
    lines: () => PHASES.map(([title, text]) => `${title}. ${text}`),
    spots: PHASES.map((_, i): Spot => ({ sel: `.st-rail .st-node:nth-of-type(${i + 1})`, side: "between", tap: true })) },
  { id: "xray", screen: "landing", target: [".xray"], title: "Hidden risks", pose: "explaining",
    lines: () => XRAY_TALK.lines, spots: XRAY_TALK.spots },
  { id: "idea", screen: "landing", target: [".steps"], title: "How it works", pose: "explaining",
    lines: () => STEPS_TALK.lines, spots: STEPS_TALK.spots },
  { id: "paste", screen: "landing", target: [".composer .panel"], title: "Paste the request", pose: "explaining",
    lines: () => ["Your client's message goes here.", "Paste it, type it, or dictate it."] },
  { id: "run", screen: "landing", target: [".composer .primary"], title: "Analyse", pose: "happy", demo: true,
    lines: () => ["This button does the reading.", "Press Next and I'll run a sample for you."] },
  { id: "ready", screen: "evidence", target: [".meter"], title: "Where you stand", pose: "explaining",
    lines: (w) => [`You are ${w.ready}% ready to quote.`, `${count(w, "unclear")} unclear and ${count(w, "missing")} missing.`, "Now the three newest tools."] },

  { id: "history", feature: 1, screen: "compare", target: [".versions"], title: "Clients change their minds", pose: "thinking",
    lines: () => ["Every new client message is checked against the earlier version.", "It looks at budget, deadline, page count and features."] },
  { id: "message", feature: 1, screen: "compare", target: ["#chg"], title: "The new message", pose: "reading",
    lines: () => ["Paste the later message here, then press Check for changes.", "No AI guesses: it compares what both messages actually say."] },
  { id: "creep", feature: 1, screen: "compare", target: [".chg-result", ".versions"], title: "Scope-creep warning", pose: "error", enter: "br-tour-changes",
    lines: () => ["Each change shows the old words beside the new ones.", "Less budget or time with more work? Re-quote before you accept."] },

  { id: "type", feature: 2, screen: "radar", target: [".radar-top"], title: "What was never said", pose: "processing",
    lines: (w) => !w.radar ? ["The radar checks what the client forgot to mention."]
      : !w.radar.type ? ["I can't tell what kind of project this is.", "So I won't guess a checklist. Ask the client first."]
      : [`This looks like: ${w.radar.label}.`, `${missed(w).length} of ${w.radar.items.length} checks were never mentioned.`] },
  { id: "gaps", feature: 2, screen: "radar", target: RADAR, title: "The gaps", pose: "confused",
    lines: (w) => missed(w).length
      ? [`For example: ${missed(w)[0].label}.`, "Each gap has a severity and a question ready to ask."]
      : ["Gaps appear here with a severity and a question to ask."] },
  { id: "covered", feature: 2, screen: "radar", target: [".radar-cols > section:nth-child(2)", ".radar-top"], title: "Proof for the rest", pose: "happy",
    lines: () => ["Covered items quote the client's exact words.", "So you can see why each one was ticked."] },

  { id: "link", feature: 3, screen: "compare", target: [".share"], title: "Ask the client directly", pose: "explaining",
    lines: () => ["Your ranked open questions become one private link.", "Press Create client link when you are ready."] },
  { id: "client", feature: 3, screen: "compare", target: [".share .row", ".share"], title: "No login for them", pose: "greeting",
    lines: () => ["Your client just opens it and types their answers.", "No account needed. The link expires after seven days."] },
  { id: "replies", feature: 3, screen: "compare", target: [".share .owner", ".share"], title: "Replies sorted for you", pose: "thinking",
    lines: () => ["Press Check replies: each question is Answered, Unsure or Open.", "Then press Compare to update your readiness."] },

  { id: "done", screen: "evidence", target: ['[data-stage="results"]'], title: "Send it", pose: "celebrating",
    lines: () => ["Copy the brief or export a PDF. That's the tour!", "Click me any time to ask about this brief."] },
];

/** The stops that make sense right now: the request-box stops only exist before there is a brief. */
export const stopsFor = (hasBrief: boolean): Stop[] => STOPS.filter((s) => s.screen !== "landing" || !hasBrief);
