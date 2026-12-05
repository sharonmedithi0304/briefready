export type Status = "confirmed" | "unclear" | "missing";
export type Risk = "High" | "Medium" | "Low";
export interface Point {
  id: string; category: string; title: string; status: Status; risk: Risk;
  quotes: string[]; spans: [number, number][]; question: string | null; note: string;
  asked: string | null; asked_span: [number, number] | null;
  answer?: string;
}
export interface Result {
  points: Point[]; unclaimed: string[]; rejected: number; discarded: { quote: string; reason: string }[]; mode: "ai" | "rules"; warning: string | null;
}

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export async function analyze(text: string): Promise<Result> {
  let reply: Response;
  try {
    reply = await fetch(`${API}/api/analyze`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(90000),
    });
  } catch {
    throw new Error("Cannot reach the server. It may be waking up; try again in a minute.");
  }
  if (reply.status === 429) throw new Error("Too many requests. Wait a minute and try again.");
  if (!reply.ok) throw new Error("The request could not be analysed. Check its length and try again.");
  return reply.json();
}

export async function verifyQuote(text: string, quote: string): Promise<{ found: boolean; match: string | null }> {
  const reply = await fetch(`${API}/api/verify`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, quote }),
    signal: AbortSignal.timeout(30000),
  });
  if (!reply.ok) throw new Error("verify failed");
  return reply.json();
}

export const resolved = (p: Point) => p.status === "confirmed" || !!p.answer?.trim();

/** Only quoted or user-supplied details appear; everything else is To be confirmed. */
export function brief(points: Point[]): string {
  const titles = [...new Set(points.map((p) => p.title))];
  return titles.map((title) => {
    const lines = points.filter((p) => p.title === title).map((p) =>
      p.answer?.trim() ? `${p.answer.trim()} (added by you)`
        : p.status === "confirmed" ? p.quotes.map((q) => `"${q}"`).join(", ") : "To be confirmed");
    return `${title}:\n${[...new Set(lines)].map((l) => `  - ${l}`).join("\n")}`;
  }).join("\n\n");
}

export function checklist(points: Point[]): string {
  const items = points.filter((p) => p.category === "deliverables" || p.category === "features");
  const known = items.filter(resolved).flatMap((p) =>
    (p.answer?.trim() ? [p.answer.trim()] : p.quotes).map((item) => `[ ] ${item}`));
  const open = items.filter((p) => !resolved(p)).map((p) => `[ ] ${p.title}: To be confirmed`);
  return [...known, ...new Set(open)].join("\n");
}

export function questions(points: Point[]): string {
  const open = points.filter((p) => !resolved(p));
  const list = (title: string, items: Point[]) => {
    const unique = [...new Set(items.map((p) => p.question))];
    return unique.length ? `${title}\n${unique.map((q, i) => `${i + 1}. ${q}`).join("\n")}` : "";
  };
  return [list("Before I can quote:", open.filter((p) => p.risk === "High")),
    list("Can wait until kickoff:", open.filter((p) => p.risk !== "High"))]
    .filter(Boolean).join("\n\n") || "No open questions.";
}
