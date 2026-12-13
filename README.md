# BriefReady

Paste a client request and get an editable brief. Every quote is checked against the original text; anything unsettled reads **To be confirmed**.

Team Stack Smugglers: Medithi Sharon, Vakapalli Sathvika, Triveni Mannem, Narendira Kumar S V.

## Run locally
Backend:

    cd backend
    python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
    pip install -r requirements.txt
    export GEMINI_API_KEY=your_key                      # PowerShell: $env:GEMINI_API_KEY="your_key"
    uvicorn app.main:app --reload

Frontend:

    cd frontend
    npm install
    npm run dev

Tests: `cd backend && python -m pytest`

## Deploy
- **Render** (root `backend`): build `pip install -r requirements.txt`; start `uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips='*'`; set `GEMINI_API_KEY`, `GEMINI_MODEL`, `ALLOWED_ORIGINS` (your Vercel URL).
- **Vercel** (root `frontend`): set `VITE_API_URL` (your Render URL).

## How it works
Gemini proposes candidates → code verifies each quote → rules assign status and risk → a completeness check adds Missing items. Without a key, a limited keyword mode runs and says so.

Risk = scope impact + unverifiability + pricing dependency (each 1–3): High ≥ 7, Medium 5–6, Low ≤ 4. See `backend/app/rules.py`.

## Architecture
```
Client message
   |
   v
React + Vite (Vercel) --POST /api/analyze--> FastAPI (Render)
                                                |
              Gemini proposes candidate quotes  |  (schema-constrained JSON, model fallback)
                                                v
                        verify.py: does each quote exist in the original text?
                          yes -> kept, with exact character span
                          no  -> discarded and reported to the user
                                                v
                        rules.py / engine.py: status + risk decided in code
                                                v
                        completeness check -> Missing items, price-ask detection,
                        compound risks, readiness score
```
Other endpoints: `/api/verify` (the Proof panel), `/api/risk-review` (live re-score as answers change), `/api/rubric`, `/api/health`.

## Technical decisions
- **Fail-closed, not fail-open.** The model never decides what is "confirmed". It only suggests quotes. Code checks each one against the source text, so a hallucinated quote cannot reach the brief.
- **Status and risk are deterministic.** The rubric is visible at `/api/rubric`, so the same input gives the same risk every time.
- **Assumptions are never facts.** A price request is not a budget. A vague word ("quickly", "jaldi", "tight budget") is Unclear, never Confirmed.
- **Graceful degradation.** If Gemini is unavailable, a keyword mode still runs (English and Hinglish vague terms, dates, budgets). The response says `mode: "rules"` and the UI shows a warning.
- **Two Worlds forks are hand-written**, not AI-generated, so they are predictable. They only appear for website, app and dashboard requests. Other requests open the Evidence view.
- **Unicode-safe spans.** Python counts code points, so the frontend uses `Array.from` to highlight the same characters.
- **Tests.** `cd backend && pytest` (28 tests: verification, risk rubric, engine, API, offline rules).

## Limitations
- A verified quote does not prove the AI chose the right category, so every label is editable.
- Rate limiting is basic and in memory.
- Nothing is stored by this app. Gemini's data terms apply to submitted text.

## Disclosures
Gemini API for extraction. Initial code base generated with Claude (AI assistance). Libraries: FastAPI, HTTPX, React, Vite, Three.js, React Three Fiber. Fonts: Inter and Space Grotesk (Google Fonts).

## Demo samples
The four demo samples open instantly from saved results (`frontend/src/snapshot.json`), labelled "Saved sample" in the app. They are built by `backend/tools/make_samples_snapshot.py`: the candidate quotes are written by hand, then pass through the same fail-closed pipeline as live requests (every quote verified against the text, status and risk decided by the rules). They are not live AI output. Any text you type or paste is analysed live with Gemini, falling back to keyword rules if the AI is unavailable. In the Client reply view, a category counts as answered when the client's reply contains a verified, specific quote for it.

## Accuracy, limits and data handling

**Measured on a hand-labelled development set** (`backend/eval/labelled.json`, 20 requests incl. Hinglish; run `python -m eval.run_eval`):
vague-term precision 1.00, recall 1.00, budget/deadline status accuracy 1.00 in keyword-rules mode.
Honest caveat: the set was written and tuned by the same team, so these numbers show regression safety, not generalisation. An independent set labelled by other people is a Round 3 task. CI fails if any metric drops below 0.90.

**Prompt injection:** client text is treated as data. The `<request>` delimiter is neutralised before the Gemini call, the model only proposes quotes, and `verify.py` rejects any quote not literally present in the client's text, so an injected instruction cannot create a Confirmed item. Covered by `tests/test_hardening.py`.

**Data handling:** our server stores no request text. When AI mode is used, the request text is sent to the Gemini API for extraction; in keyword-rules mode nothing leaves the server. Brief history stays in the browser (localStorage, up to 20 briefs).

**Known limits:** free-tier cold starts and Gemini quota (a keyword fallback with a visible warning runs instead); demo samples are saved results labelled "Saved sample"; Two Worlds covers website, app and dashboard requests only; the Client reply check ignores hedged answers ("maybe", "not sure", "depends") but remains a heuristic.

## Scout, the AI companion
A small animated 3D robot (`frontend/src/companion/`) stays on screen across every section. It reads the live app state, narrates with browser text-to-speech plus subtitles, runs an optional guided tour over the real UI, and answers typed questions.
- **State and narration** come only from real analysis data (counts, quotes, blockers). Nothing is invented; while a request is processing it never claims to be finished.
- **Typed questions** go to `POST /api/companion`. The Gemini key stays on the server (`backend/app/companion.py`). With no key, or on failure, the panel shows a clearly labelled offline answer built from what is on screen.
- **Voice** is output only (no microphone). Mute and replay are in the panel; if autoplay is blocked, subtitles show and a play button appears.
- **Fallbacks:** no WebGL or a 3D error switches to a flat SVG robot; the app works the same if Scout fails to load.
