import { resolved, SAMPLES } from "../model";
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
  act?: Act;
}

/** A button the robot presses for you, once it has said the stop's first lines. */
export interface Act {
  press: string;
  /** Read off the screen: what to say about what happened, or null while it is still working. */
  result: () => string[] | null;
  /** Said if nothing has happened after a while. */
  slow: string[];
  /** The button is only pressed when this is true. */
  when?: (w: Workflow) => boolean;
}

const open = (w: Workflow) => w.points.filter((p) => !resolved(p));
const count = (w: Workflow, status: string) => open(w).filter((p) => p.status === status).length;

const NO_ANSWER = ["The server did not answer just now.", "Press the button again in a moment and you'll see the check."];

/** Reads the verdict under the Proof box. */
const verdict = (rejected: string[], verified: string[]) => () => {
  const text = document.querySelector(".proof .verdict")?.textContent;
  if (!text) return null;
  return text.startsWith("Rejected") ? rejected : text.startsWith("Verified") ? verified : NO_ANSWER;
};

/** A link is only made for you on a sample. Your own client's words are never shared without your click. */
const canDemoLink = (w: Workflow) => open(w).length > 0 && SAMPLES.some((s) => s.text === w.source);

const STOPS: Stop[] = [
  { id: "idea", screen: "landing", target: ".steps", title: "How it works", pose: "greeting",
    lines: () => ["Hi, I'm Scout. Let me show you around.", "Every quote is checked against the client's own words."] },
  { id: "paste", screen: "landing", target: ".composer .panel", title: "Paste the request", pose: "explaining",
    lines: () => ["Your client's message goes here.", "Paste it, type it, or dictate it."] },
  { id: "run", screen: "landing", target: ".composer .primary", title: "Analyse", pose: "happy", demo: true,
    lines: () => ["This button does the reading.", "Press Next and I'll run the gym sample for you."] },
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
  { id: "proof", screen: "evidence", target: ".panel.proof", title: "Proof, not promises", pose: "explaining",
    lines: () => ["This is the part that matters most. Proof, not promises.", "Every line I show must exist in your client's own words.", "If the AI suggests a quote that isn't there, it is thrown out and listed here."] },
  { id: "proof-lie", screen: "evidence", target: ".panel.proof", title: "Watch a lie get rejected", pose: "confused",
    lines: () => ["Don't take my word for it. Let's lie on purpose.", "I'll claim the client asked for an online payment gateway."],
    act: {
      press: '[data-act="fake-claim"]',
      result: verdict(
        ["Rejected, instantly.", "Those words are not in the request.", "So a made-up feature can't slip into your quote as free work."],
        ["This one is verified.", "Your client really did write those words."]),
      slow: NO_ANSWER,
    } },
  { id: "proof-real", screen: "evidence", target: ".panel.proof", title: "Now a real quote", pose: "happy",
    lines: () => ["Now the same check on a real line.", "These words are copied from the client's message."],
    act: {
      press: '[data-act="real-quote"]',
      result: verdict(
        ["The check could not match that line."],
        ["Verified.", "Same check, honest answer.", "After the tour, type your own claim and try to fool it."]),
      slow: NO_ANSWER,
    } },
  { id: "board", screen: "board", target: ".kpis", title: "Risk board", pose: "processing",
    lines: (w) => ["This board ranks what could cost you.", w.alerts.length ? `I found ${w.alerts.length} combined ${w.alerts.length === 1 ? "risk" : "risks"}.` : "No combined risks here."] },
  { id: "reply", screen: "compare", target: "main", title: "Client reply", pose: "explaining",
    lines: () => ["Paste the client's answer here.", "I show which open points it really settles."] },
  { id: "link", screen: "compare", target: ".share", title: "Client confirmation link", pose: "explaining",
    lines: (w) => open(w).length
      ? ["No need to chase your client over chat.", "Your open questions, riskiest first, become one private link.",
        canDemoLink(w) ? "Watch, I'll create one for this sample." : "Press Create client link when you are ready to share."]
      : ["This is the client confirmation link.", "This brief has nothing left to ask, so there is no link to make here.", "When points are open, they become one private link for your client."],
    act: {
      press: '[data-act="create-link"]',
      when: canDemoLink,
      result: () => document.querySelector(".share .linkbox") ? ["There it is.", "Copy it and send it on WhatsApp or email."]
        : document.querySelector('.share [role="alert"]') ? ["The server could not make the link just now.", "Press Create client link again in a moment."] : null,
      slow: ["The server is still waking up.", "The link will appear here when it is ready."],
    } },
  { id: "link-client", screen: "compare", target: ".share", title: "What your client sees", pose: "greeting",
    lines: () => ["Your client opens it and sees only a few simple questions.", "They answer in their own words. No account, no app.", "If they are not sure, they can simply say so.", "The link expires after seven days."] },
  { id: "link-replies", screen: "compare", target: ".share", title: "See the replies", pose: "reading",
    lines: () => ["Back here, you press Check replies.", "Each question shows as Answered, Unsure or Open.", "Their words land in the reply box.", "Press Compare, and your readiness updates."] },
  { id: "radar", screen: "radar", target: ".radar-top", title: "Radar", pose: "thinking",
    lines: () => ["Radar lists what the client forgot to mention.", "Ask about these before they become free work."] },
  { id: "done", screen: "evidence", target: '[data-stage="results"]', title: "Send it", pose: "celebrating",
    lines: () => ["Copy the brief or export a PDF. That's the tour!", "Click me any time to ask about this brief."] },
];

/** The stops that make sense right now: the request-box stops only exist before there is a brief. */
export const stopsFor = (hasBrief: boolean, hasWorlds: boolean): Stop[] =>
  STOPS.filter((s) => (s.screen === "landing" ? !hasBrief : true) && (s.id !== "worlds" || !hasBrief || hasWorlds));
