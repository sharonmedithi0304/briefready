// Saves real engine output for the demo samples so they open instantly.
// Usage (backend running WITH your GEMINI_API_KEY):  node scripts/snapshot.mjs http://localhost:8000
import { readFileSync, writeFileSync } from "node:fs";

const api = process.argv[2] ?? "http://localhost:8000";
const samples = JSON.parse(readFileSync(new URL("../src/samples.json", import.meta.url), "utf-8"));
const call = async (text) => {
  const r = await fetch(`${api}/api/analyze`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json();
};
const out = {};
for (const s of samples) {
  const analysis = await call(s.text);
  const after = await call(`${s.text}\n\nClient reply: ${s.reply}`);
  if (analysis.mode !== "ai" || after.mode !== "ai") console.warn(`! ${s.name}: not AI mode (${analysis.mode}/${after.mode}). Start the backend with GEMINI_API_KEY.`);
  out[s.text] = { analysis, after, saved_at: new Date().toISOString() };
  console.log(`saved ${s.name}: ${analysis.points.length} points, mode ${analysis.mode}`);
}
writeFileSync(new URL("../src/snapshot.json", import.meta.url), JSON.stringify(out, null, 1));
