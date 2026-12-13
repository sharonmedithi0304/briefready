const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

/** Asks the backend (which holds the AI key). Returns null when no live answer is available, never throws. */
export async function askCompanion(question: string, context: unknown, history: { role: string; text: string }[]): Promise<string | null> {
  try {
    const reply = await fetch(`${API}/api/companion`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: question.slice(0, 400), context, history }), signal: AbortSignal.timeout(12000),
    });
    if (!reply.ok) return null;
    const data = await reply.json();
    return data.mode === "ai" && typeof data.answer === "string" && data.answer.trim() ? data.answer.trim() : null;
  } catch { return null; }
}
