import type { Workflow } from "./context";

/** Everything the robot says on its own. Short, friendly sentences filled with live numbers. */
export const SCRIPT = {
  welcome: ["Hi there! I'm your BriefReady buddy.", "I check what your client really said.", "Pick a sample, or paste a request."],
  tour: ["Tour time! Sit back and enjoy.", "Scroll or click any time to take over."],
  input: ["Here's the request box.", "Paste your client's message, then press Analyse."],
  analysis: ["Let's peek at the risks.", "Open points show what could cost you."],
  results: ["Here are your results!", "Copy them, or send your client the open questions."],
  safe: ["Woohoo! This one looks safe to quote."],
  error: ["Uh oh, that didn't work.", "Have a look at the message on screen."],
};

export const adopted = (w: Workflow) => ["Reply folded in!", `You're now ${w.ready}% ready to quote.`];
