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
- **Render** (root `backend`): build `pip install -r requirements.txt`; start `uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips='*'`; set `GEMINI_API_KEY`, `GEMINI_MODEL`, `ALLOWED_ORIGINS` (your Vercel URL), and for client confirmation links `SUPABASE_URL` (base URL, no `/rest/v1`) and `SUPABASE_SERVICE_KEY`. Run `backend/supabase.sql` once in the Supabase SQL editor. Without Supabase, links use temporary local storage and the app says so.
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

## Round 3 improvements
Three improvements, all deterministic and covered by tests (`cd backend && pytest`, 54 passing).

**1. Contradiction and scope-change detection across versions** (`app/changes.py`, `POST /api/compare-versions`, Versions panel). Paste a later client message and it is compared with the first one: deadline moved earlier or later, page count up or down, budget changed, features added or dropped. A verdict is returned (No changes, Changes found, Scope creep warning), every change cites the old and new quote, and scope-creep changes trigger a "re-quote needed" warning. No AI decides the verdict.

**2. Project-type omission radar** (`app/radar.py`, `POST /api/radar`, Radar tab). The request is classified (website, mobile app, dashboard, e-commerce, branding and others) and checked against what that kind of project usually needs: content, hosting, payment, admin access and similar. Items the client never mentioned are listed with a severity and a ready-to-send question. Items the client did mention show the quote that proves it.

**3. Shareable client confirmation page** (`app/threads.py`, `/api/threads`, Client link and Check replies). The freelancer turns the ranked open questions into a private link. The client opens it with no account, answers, and the freelancer presses Check replies to see Answered, Hedged and Open counts and the readiness score rise. Answers are stored in Postgres (Supabase) with two random tokens: a public link id for the client and a separate owner key (sent as `X-Owner-Key`) for the freelancer. Links expire after 7 days. Row-level security is on and the table has no public policy, so it can only be reached through our backend.

**Evaluation.** Hand-labelled sets in `backend/eval` (run `python -m eval.run_eval`): vague terms precision/recall 1.00 on 20 requests, radar project-type accuracy 1.00 and high-missing precision/recall 1.00 on 24 requests, version changes precision/recall 1.00 and scope-creep accuracy 1.00 on 20 pairs. These sets were written by the team, so they show regression safety, not generalisation. CI fails if a metric drops below 0.90.

**Landing page.** A single WebGL scene (Three.js) shows a lens verifying a client message, claims sorting into Confirmed, Unclear and Missing, and a block tower where hollow blocks are what the client never said. Click a hollow block to answer it and watch it solidify. Mobile, reduced-motion and no-WebGL visitors get a 2D version. Status colours are the same everywhere: green Confirmed, coral Unclear, amber Missing. The request box accepts dictation (browser speech recognition; the words land in the box for review and nothing is submitted automatically).

**Data handling in Round 3.** Request text is not stored by our server. Only client answers on a confirmation link are stored, for 7 days, with the question list and a title. Secrets (`GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`) live only in Render environment variables. If Postgres is unavailable the app falls back to temporary storage and tells the user. Dictation uses the browser's own speech service.

## Technical decisions
- **Fail-closed, not fail-open.** The model never decides what is "confirmed". It only suggests quotes. Code checks each one against the source text, so a hallucinated quote cannot reach the brief.
- **Status and risk are deterministic.** The rubric is visible at `/api/rubric`, so the same input gives the same risk every time.
- **Assumptions are never facts.** A price request is not a budget. A vague word ("quickly", "jaldi", "tight budget") is Unclear, never Confirmed.
- **Graceful degradation.** If Gemini is unavailable, a keyword mode still runs (English and Hinglish vague terms, dates, budgets). The response says `mode: "rules"` and the UI shows a warning.
- **Two Worlds forks are hand-written**, not AI-generated, so they are predictable. They only appear for website, app and dashboard requests. Other requests open the Evidence view.
- **Unicode-safe spans.** Python counts code points, so the frontend uses `Array.from` to highlight the same characters.
- **Tests.** `cd backend && pytest` (54 tests: verification, risk rubric, engine, API, offline rules, radar, version changes, client threads, injection hardening).

## Limitations
- A verified quote does not prove the AI chose the right category, so every label is editable.
- Rate limiting is basic and in memory.
- Briefs and analysis are not stored by our server. The only stored data is a client's answers on a shared confirmation link (see Round 3). Gemini's data terms apply to submitted text in AI mode.

## Disclosures
Gemini API for extraction. Supabase (Postgres) stores client confirmation links. Initial code base, the Round 3 backend and the landing-page 3D work were built with Claude (AI assistance), reviewed and tested by the team. Libraries: FastAPI, HTTPX, React, Vite, Three.js, React Three Fiber. Fonts: Inter and Space Grotesk (Google Fonts).

## Demo samples
The four demo samples open instantly from saved results (`frontend/src/snapshot.json`), labelled "Saved sample" in the app. They are built by `backend/tools/make_samples_snapshot.py`: the candidate quotes are written by hand, then pass through the same fail-closed pipeline as live requests (every quote verified against the text, status and risk decided by the rules). They are not live AI output. Any text you type or paste is analysed live with Gemini, falling back to keyword rules if the AI is unavailable. In the Client reply view, a category counts as answered when the client's reply contains a verified, specific quote for it.

## Accuracy, limits and data handling

**Measured on a hand-labelled development set** (`backend/eval/labelled.json`, 20 requests incl. Hinglish; run `python -m eval.run_eval`):
vague-term precision 1.00, recall 1.00, budget/deadline status accuracy 1.00 in keyword-rules mode.
Honest caveat: the set was written and tuned by the same team, so these numbers show regression safety, not generalisation. An independent set labelled by other people is still open work. CI fails if any metric drops below 0.90.

**Prompt injection:** client text is treated as data. The `<request>` delimiter is neutralised before the Gemini call, the model only proposes quotes, and `verify.py` rejects any quote not literally present in the client's text, so an injected instruction cannot create a Confirmed item. Covered by `tests/test_hardening.py`.

**Data handling:** our server stores no request text. When AI mode is used, the request text is sent to the Gemini API for extraction; in keyword-rules mode nothing leaves the server. Brief history stays in the browser (localStorage, up to 20 briefs).

**Known limits:** free-tier cold starts and Gemini quota (a keyword fallback with a visible warning runs instead); demo samples are saved results labelled "Saved sample"; Two Worlds covers website, app and dashboard requests only; the Client reply check ignores hedged answers ("maybe", "not sure", "depends") but remains a heuristic.
