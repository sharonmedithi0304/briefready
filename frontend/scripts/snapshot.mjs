// Saves real AI output for the demo samples so they open instantly.
// Usage (backend running WITH your GEMINI_API_KEY):  node scripts/snapshot.mjs http://localhost:8000
// Free Gemini keys allow ~5 requests/minute, so calls are paced and retried. Rules-mode results are never saved.
import { readFileSync, writeFileSync } from "node:fs";

const api = process.argv[2] ?? "http://localhost:8000";
const samples = JSON.parse(readFileSync(new URL("../src/samples.json", import.meta.url), "utf-8"));
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

async function aiCall(label, text) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const r = await fetch(`${api}/api/analyze`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
    if (r.ok) {
      const data = await r.json();
      if (data.mode === "ai") { console.log(`  ok  ${label}`); return data; }
    }
    console.log(`  ... ${label}: not AI yet (attempt ${attempt}/4), waiting 65s for the quota to reset`);
    await wait(65);
  }
  return null;
}

const out = {};
for (const s of samples) {
  console.log(s.name);
  const analysis = await aiCall("request", s.text);
  await wait(15);
  const after = await aiCall("request + client reply", `${s.text}\n\nClient reply: ${s.reply}`);
  await wait(15);
  if (analysis && after) out[s.text] = { analysis, after, saved_at: new Date().toISOString() };
  else console.log(`! ${s.name} NOT saved (AI unavailable). It will run live instead.`);
}
writeFileSync(new URL("../src/snapshot.json", import.meta.url), JSON.stringify(out, null, 1));
console.log(`Saved ${Object.keys(out).length} of ${samples.length} samples.`);
