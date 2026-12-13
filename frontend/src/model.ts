export type Status = "confirmed" | "unclear" | "missing";
export type Risk = "High" | "Medium" | "Low";

export interface CompoundRisk {
  id: string;
  title: string;
  severity: Risk;
  categories: string[];
  detail: string;
  action: string;
}

export interface RiskProfile {
  overall_risk: Risk;
  readiness_score: number;
  total_risk_score: number;
  quote_confidence: string;
  counts: {
    confirmed: number;
    unclear: number;
    missing: number;
    resolved: number;
    unresolved: number;
    high: number;
    medium: number;
    low: number;
  };
  compound_risks: CompoundRisk[];
  top_blockers: { id: string; category: string; title: string; risk: Risk; status: Status; question: string | null }[];
}

export interface ApiMeta {
  mode: "ai" | "rules";
  model: string | null;
  fallback_used: boolean;
  cached?: boolean;
  attempts: number;
  latency_ms: number;
  error_code: string | null;
  candidates_received: number;
  candidates_verified: number;
}

export interface Point {
  id: string; category: string; title: string; status: Status; risk: Risk;
  risk_score?: number;
  risk_factors?: string[];
  quotes: string[]; spans: [number, number][]; question: string | null; note: string;
  asked: string | null; asked_span: [number, number] | null;
  answer?: string;
}

export interface RadarItem { id: string; label: string; severity: Risk; present: boolean; evidence: string | null; question: string | null }
export interface Radar { type: string | null; label: string; confidence: string; alert: "High" | "Medium" | "Low" | "Unknown"; items: RadarItem[]; missing: string[]; note?: string }
export interface Change { kind: string; title: string; before: string | null; after: string | null; severity: Risk; scope_risk: boolean }
export interface Changes { changes: Change[]; verdict: "No changes" | "Changes found" | "Scope creep warning"; warning: string | null; counts: { total: number; scope_risk: number } }
export interface ThreadQuestion { id: string; category: string; question: string }
export type AnswerState = "answered" | "hedged" | "open";

export interface Result {
  radar?: Radar;
  points: Point[]; unclaimed: string[]; rejected: number; discarded: { quote: string; reason: string }[];
  mode: "ai" | "rules"; warning: string | null;
  risk_profile?: RiskProfile;
  api_meta?: ApiMeta;
}

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

async function readErrorDetail(reply: Response, fallback: string): Promise<string> {
  try {
    const payload = await reply.json();
    if (typeof payload?.detail === "string" && payload.detail.trim()) return payload.detail;
  } catch {
    // Ignore non-JSON error bodies and use fallback.
  }
  return fallback;
}

const ANALYZE_CACHE_TTL_MS = 5 * 60_000;
const _analyzeCache = new Map<string, { expires: number; data: Result }>();

export async function analyze(text: string): Promise<Result> {
  const key = text.trim();
  const hit = _analyzeCache.get(key);
  if (hit && hit.expires > Date.now()) {
    return structuredClone(hit.data);
  }
  _analyzeCache.delete(key);

  let reply: Response;
  try {
    reply = await fetch(`${API}/api/analyze`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(45000),
    });
  } catch {
    throw new Error("Cannot reach the server. It may be waking up; try again in a minute.");
  }
  if (reply.status === 429) {
    const retryAfter = reply.headers.get("Retry-After");
    throw new Error(retryAfter ? `Too many requests. Wait ${retryAfter}s and try again.` : "Too many requests. Wait a minute and try again.");
  }
  if (!reply.ok) {
    throw new Error(await readErrorDetail(reply, "The request could not be analysed. Check its length and try again."));
  }
  const data: Result = await reply.json();
  if (data.mode === "ai") {
    if (_analyzeCache.size >= 15) {
      const oldest = _analyzeCache.keys().next().value;
      if (oldest !== undefined) _analyzeCache.delete(oldest);
    }
    _analyzeCache.set(key, { expires: Date.now() + ANALYZE_CACHE_TTL_MS, data: structuredClone(data) });
  }
  return data;
}

export async function verifyQuote(text: string, quote: string): Promise<{ found: boolean; match: string | null }> {
  const reply = await fetch(`${API}/api/verify`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, quote }),
    signal: AbortSignal.timeout(30000),
  });
  if (!reply.ok) throw new Error(await readErrorDetail(reply, "verify failed"));
  return reply.json();
}

export async function reviewRisk(points: Point[], text: string): Promise<{ risk_profile: RiskProfile }> {
  const reply = await fetch(`${API}/api/risk-review`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ points, text }),
    signal: AbortSignal.timeout(15000),
  });
  if (!reply.ok) throw new Error(await readErrorDetail(reply, "risk review failed"));
  return reply.json();
}

export interface HealthStatus {
  ok: boolean;
  ai: boolean;
  ai_configured?: boolean;
  model?: string;
  fallback_models?: string[];
  categories?: number;
  version?: string;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const reply = await fetch(`${API}/api/health`, { method: "GET", signal: AbortSignal.timeout(15000) });
  if (!reply.ok) throw new Error("health unavailable");
  return reply.json();
}

let _lastWarmupAt = 0;
export function warmupServer(): void {
  const now = Date.now();
  if (now - _lastWarmupAt < 180_000) return;
  _lastWarmupAt = now;
  fetchHealth().catch(() => { _lastWarmupAt = 0; });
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

export interface Rubric {
  categories: { id: string; title: string; default_scores: { scope: number; unverifiable: number; pricing: number } }[];
  thresholds?: Record<string, string>;
  vague_term_count?: number;
  compound_risk_rules?: { id: string; title: string; severity: Risk; summary: string }[];
}
export async function rubric(): Promise<Rubric> {
  const reply = await fetch(`${API}/api/rubric`);
  if (!reply.ok) throw new Error("rubric unavailable");
  return reply.json();
}

/** Build a ready-to-send polite follow-up message from open questions only. */
export function clientFollowUp(points: Point[]): string {
  const open = points.filter((p) => !resolved(p) && p.question);
  if (!open.length) return "Thanks for the clear brief — everything needed to prepare an accurate quote is settled.";
  const urgent = [...new Set(open.filter((p) => p.risk === "High").map((p) => p.question!))];
  const later = [...new Set(open.filter((p) => p.risk !== "High").map((p) => p.question!))];
  const parts = ["Hi! Thanks for sharing the details. Before I finalize an accurate quote, could you clarify a few quick points?"];
  if (urgent.length) parts.push("Needed before quoting:\n" + urgent.map((q, i) => `${i + 1}. ${q}`).join("\n"));
  if (later.length) parts.push("Helpful before kickoff:\n" + later.map((q, i) => `${i + 1}. ${q}`).join("\n"));
  parts.push("Once these are confirmed, I'll send over a clear scope and estimate.");
  return parts.join("\n\n");
}

export interface BriefRecord {
  id: string;
  source: string;
  result: Result;
  saved: boolean;
  updatedAt: string;
}

const HISTORY_KEY = "br-brief-history-v1";

export function loadHistory(): BriefRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return seedHistory();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** First visit only: pre-fill with the saved demo samples so the dashboard is never empty. */
function seedHistory(): BriefRecord[] {
  const now = Date.now();
  return SAMPLES.flatMap((s, i) => {
    const sv = savedFor(s.text);
    return sv ? [{ id: `sample-${i}`, source: s.text, result: sv.analysis, saved: true, updatedAt: new Date(now - i * 3600_000).toISOString() }] : [];
  });
}

export function saveHistory(records: BriefRecord[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(records.slice(0, 20)));
  } catch {
    /* storage unavailable or quota exceeded */
  }
}
export function readinessOf(points: Point[], profile?: RiskProfile): number {
  if (profile) return profile.readiness_score;
  const high = points.filter((p) => p.risk === "High");
  return high.length ? Math.round((100 * high.filter(resolved).length) / high.length) : 100;
}

import samples from "./samples.json";
import snapshot from "./snapshot.json";
export const SAMPLES = samples as { name: string; text: string; reply: string }[];
type Saved = { analysis: Result; after: Result; saved_at: string; changes?: Changes; change_demo?: { message: string; result: Changes } };
/** Saved engine output for a demo sample, keyed by its exact text. Custom text is never cached. */
export const savedFor = (text: string): Saved | undefined => (snapshot as unknown as Record<string, Saved>)[text];
export const replyFor = (text: string): string => SAMPLES.find((s) => s.text === text)?.reply ?? "";

/** One representative point per category: the worst state, so a category never shows twice. */
export function byCategory(points: Point[]): Point[] {
  const rank: Record<Status, number> = { missing: 0, unclear: 1, confirmed: 2 };
  const eff = (p: Point): Status => (resolved(p) ? "confirmed" : p.status);
  const best = new Map<string, Point>();
  for (const p of points) {
    const cur = best.get(p.category);
    if (!cur || rank[eff(p)] < rank[eff(cur)]) best.set(p.category, p);
  }
  return [...best.values()];
}


// ---- Round 3: omission radar, scope changes, shareable client page
async function fetchWithRetry(input: string, init: RequestInit, networkMessage: string): Promise<Response> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fetch(input, init);
    } catch (err) {
      if (attempt === 0 && !(err instanceof DOMException && err.name === "TimeoutError")) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      throw new Error(networkMessage);
    }
  }
  throw new Error(networkMessage);
}

async function post<T>(path: string, body: unknown, fail: string): Promise<T> {
  const reply = await fetchWithRetry(
    `${API}${path}`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000) },
    "Cannot reach the server right now. It may be waking up; try again in a moment.",
  );
  if (!reply.ok) throw new Error(await readErrorDetail(reply, fail));
  return reply.json();
}

export type AskReply = { mode: "ai"; answer: string; model: string } | { mode: "none"; reason: string };
/** A question about one brief, answered by the backend. The AI key never reaches the browser. */
export const askBrief = (text: string, question: string, points: Point[]) => post<AskReply>("/api/ask", { text, question, points }, "Could not get an answer");

export const fetchRadar = (text: string) => post<Radar>("/api/radar", { text }, "Radar unavailable");

export async function compareVersions(before: string, after: string): Promise<Changes> {
  for (const sample of SAMPLES) {
    const demo = savedFor(sample.text)?.change_demo;
    if (demo && demo.message === after && before === `${sample.text}\n\nClient reply: ${replyFor(sample.text)}`) return demo.result;
  }
  return post<Changes>("/api/compare-versions", { before, after }, "Could not compare versions");
}

export const demoChangeFor = (source: string): string => savedFor(source)?.change_demo?.message ?? "";

export interface Thread { id: string; owner_key: string; expires_at: number; durable: boolean; questions: ThreadQuestion[] }
export const createThread = (title: string, source: string, qs: ThreadQuestion[]) => {
  const cleanQs = qs
    .map((q) => ({ id: q.id.slice(0, 40), category: q.category.slice(0, 40), question: q.question.trim().slice(0, 300) }))
    .filter((q) => q.question.length >= 3)
    .slice(0, 12);
  return post<Thread>(
    "/api/threads",
    { title: title.trim().slice(0, 80), source: source.slice(0, 5000), questions: cleanQs },
    "Could not create the link",
  );
};

export interface ClientThread { id: string; title: string; questions: ThreadQuestion[]; answers: Record<string, { text: string }>; expires_at: number }
export async function getClientThread(id: string): Promise<ClientThread> {
  const reply = await fetchWithRetry(
    `${API}/api/threads/${encodeURIComponent(id)}`,
    { signal: AbortSignal.timeout(45000) },
    "Cannot reach the server right now. It may be waking up; try again in a moment.",
  );
  if (!reply.ok) throw new Error(await readErrorDetail(reply, "This link is not valid or has expired."));
  return reply.json();
}
export const sendAnswers = (id: string, answers: { qid: string; text: string }[]) => post<{ saved: boolean; state: Record<string, AnswerState> }>(`/api/threads/${encodeURIComponent(id)}/answers`, { answers }, "Could not save your answers");

export interface OwnerThread { id: string; title: string; questions: ThreadQuestion[]; state: Record<string, AnswerState>; reply_text: string; counts: Record<AnswerState, number>; updated_at: number; expires_at: number }
export async function getOwnerThread(id: string, key: string): Promise<OwnerThread> {
  const reply = await fetchWithRetry(
    `${API}/api/threads/${encodeURIComponent(id)}/owner`,
    { headers: { "X-Owner-Key": key }, signal: AbortSignal.timeout(45000) },
    "Cannot reach the server right now. It may be waking up; try again in a moment.",
  );
  if (!reply.ok) throw new Error(await readErrorDetail(reply, "Could not read replies"));
  return reply.json();
}

/** Questions to send the client: the blocking ones first, then what the omission radar says is missing. */
export function clientQuestions(points: Point[], radar?: Radar): ThreadQuestion[] {
  const out: ThreadQuestion[] = []; const seen = new Set<string>();
  const STOP = new Set(["the", "and", "are", "you", "your", "who", "what", "any", "for", "that", "with", "have", "will", "can", "how", "do", "is", "a", "to", "of", "we", "by", "or", "on", "it", "our", "if", "be"]);
  const words = (q: string) => new Set((q.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/s$/, "")));
  const similar = (a: string, b: string) => { const x = words(a), y = words(b); const n = [...x].filter((w) => y.has(w)).length; return n / Math.max(1, Math.min(x.size, y.size)) >= 0.6; };
  const add = (id: string, category: string, question: string | null) => { if (question && !seen.has(question) && !out.some((o) => similar(o.question, question)) && out.length < 12) { seen.add(question); out.push({ id, category, question }); } };
  points.filter((p) => !resolved(p)).sort((a, b) => ({ High: 0, Medium: 1, Low: 2 }[a.risk] - { High: 0, Medium: 1, Low: 2 }[b.risk])).forEach((p, i) => add(`${p.category}-${i}`, p.category, p.question));
  radar?.items.filter((i) => !i.present).forEach((i) => add(`radar-${i.id}`, "radar", i.question));
  return out;
}
