BriefReady

Stop quoting blind. Proof, not promises.

Turn messy English & Hinglish client messages into deterministic, evidence-verified project briefs—before you send a quote.

Why BriefReady?

Freelancers lose hours—and entire project margins—quoting on vague WhatsApp and email requests like "need a modern website ASAP, jaldi batao".

Most AI tools summarize those messages and hallucinate certainty. BriefReady flips the model:

The AI never decides what is Confirmed.

Gemini only proposes candidate quotes in strict JSON. Deterministic Python code verifies exact Unicode character spans in the client's original text, discards anything invented, and scores scope risk against a published rubric.

What It Does

Core Verification Engine

Deterministic Brief Extraction: Paste any client message and get an editable brief where every claim is labelled Confirmed, Unclear, or Missing.

Exact-Span Evidence Verification: Every Confirmed claim carries a verbatim quote with exact character spans (verify.py). Fabricated AI quotes are automatically discarded and reported.

English & Hinglish Vague-Term Flags: Catches ambiguous phrasing like "modern", "ASAP", and "jaldi".

Budget vs. Price-Ask Guardrail: Never mistakes "how much will this cost?" for a confirmed client budget.

Published Risk Rubric & Compound Alerts: Scores risk transparently via /api/rubric and flags compound risks when multiple gaps collide.

Quote-Readiness Verdict: Outputs a quantitative score and a clear call: Do not quote blind, Clarify before quoting, or Safe to quote.

Ranked Client Questions & Verifier Stress-Test: Prioritizes clarifying questions by risk and includes a "Proof, not promises" checker where you can try to fool the verifier.

Voice Dictation (Human-in-the-Loop): Dictate directly into the request box with a mandatory review step and no auto-submit.

Zero-Downtime Keyword Fallback: Automatically switches to deterministic keyword rules if Gemini is down or rate-limited, clearly labelled on screen.

Scope Protection & Client Loop

Scope-Change & Contradiction Detection (/api/compare-versions): Compares follow-up client messages against the original request across deadlines, page counts, budgets, and features. Shows old vs. new quotes side by side and triggers a "re-quote needed" warning when scope grows without budget or deadline changes.

Project-Type Omission Radar (/api/radar): Classifies the project type and audits the brief against a tailored checklist—surfacing missing deliverables with severity ratings and ready-to-send questions, plus proving quotes for covered items.

Shareable Client Confirmation Page (/api/threads): Turns open questions into a private Supabase-backed link clients can answer with no account. Click Check replies to see Answered, Unsure, and Open counts and watch the readiness score climb in real time.

Interactive Views & Experience

Multi-View Workspace: Brief Dashboard, Evidence View, Risk Board, and Client Reply Loop.

3D Scope Tower (Structure.tsx): Visualizes brief health with solid (Confirmed), glass (Unclear), and hollow (Missing) blocks.

Two Worlds (Worlds.tsx): Contrasts what the client pictures vs. what you would actually build across six key forks to settle before quoting.

Interactive 3D Landing Scene (Landing.tsx): A live verification lens scanning a client message—click any hollow block to answer it directly. Includes a 2D fallback for mobile and non-WebGL browsers.

Scout Companion (robot/): A guided companion with a narrated tour and preset Q&A that answers strictly from verified brief data.

Saved Demo Samples: Pre-loaded examples (including a complete all-green Bakery sample) clearly marked as "Saved sample".

Architecture & Data Flow

Browser (React 18 + Vite + TypeScript + Three.js on Vercel)
   │
   ▼  HTTPS (strict CORS + rate limits + delimiter neutralization)
FastAPI Backend (11 endpoints on Render)
   ├── 1. extract.py  ──▶ Gemini (schema-constrained JSON + timeout failover + cache)
   ├── 2. verify.py   ──▶ Exact normalized quote match + Unicode character spans
   ├── 3. rules.py    ──▶ Deterministic status assignment (Confirmed / Unclear / Missing)
   ├── 4. engine.py   ──▶ Completeness check, price-ask guardrail, compound risks, score
   ├── 5. changes.py  ──▶ /api/compare-versions (rule-based scope-creep diff)
   ├── 6. radar.py    ──▶ /api/radar (project-type omission checklist)
   └── 7. threads.py  ──▶ /api/threads ──▶ Supabase Postgres (`threads` table, RLS on, 7-day TTL)


Hardest Technical Problem Solved

Making the AI incapable of inventing evidence while staying resilient on real-world messages. Naive exact matching breaks on curly quotes, whitespace, and casing, while Hinglish text exposes index mismatches between Python Unicode code points and JavaScript UTF-16 string indices. We solved this with normalized matching in verify.py paired with Array.from span alignment on the frontend, plus Gemini timeout failover so slow model responses never hang the UI.

Security & Privacy

Zero Raw-Text Retention: Client request text is never stored on the server. Only client answers submitted via confirmation links are stored, and they auto-expire after 7 days.

Split-Key Thread Access: Clients receive a public link ID; freelancers authenticate with a separate X-Owner-Key header verified via constant-time comparison.

Database & API Hardening: Supabase Row-Level Security (RLS) is enabled with no public policy, secrets live strictly in Render environment variables, CORS allows only the Vercel origin, and endpoints enforce rate limits, length limits, and prompt-injection delimiter neutralization.

Testing & Evaluation Benchmarks

Suite

Command

Result

Backend Unit & Integration

pytest (backend/tests/)

57 tests passing (verifier, rubric, engine, API, keyword mode, radar, versions, threads, prompt-injection hardening)

Vague Terms Eval

python -m eval.run_eval

1.00 precision / recall (20 requests)

Radar Classification Eval

python -m eval.run_eval

1.00 accuracy (24 requests)

Version Changes Eval

python -m eval.run_eval

1.00 precision / recall (20 pairs)

CI Gate

.github/workflows/ci.yml

Fails automatically if any eval metric drops below 0.90

Frontend Build & UI

npm run build

Strict TypeScript compile + production build + headless checks at 1500×860 and 1366×650

Repository Structure

briefready/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI app (11 REST endpoints, CORS, rate limits)
│   │   ├── extract.py       # Gemini schema-constrained extraction + failover + cache
│   │   ├── verify.py        # Exact Unicode span quote verifier
│   │   ├── rules.py         # Deterministic claim classification & vague-term rules
│   │   ├── engine.py        # Risk rubric, compound alerts, quote-readiness scoring
│   │   ├── changes.py       # Scope-change & contradiction diffing
│   │   ├── radar.py         # Project-type omission radar
│   │   └── threads.py       # Supabase-backed client confirmation links
│   ├── eval/                # Labelled eval sets + run_eval.py
│   ├── tests/               # 57 unit, integration & hardening tests
│   └── supabase.sql         # Postgres schema & RLS setup for `threads`
└── frontend/
    └── src/
        ├── Landing.tsx      # 3D verification-lens scene + 2D fallback
        ├── Dashboard.tsx    # Brief Dashboard, Evidence view, Risk board
        ├── Structure.tsx    # 3D Scope Tower
        ├── Worlds.tsx       # Two Worlds (6 forks comparison)
        ├── Versions.tsx     # Scope-change comparison panel
        ├── Radar.tsx        # Omission radar UI
        ├── ClientPage.tsx   # Shareable client confirmation page
        ├── Mic.tsx          # Voice dictation with review step
        └── robot/           # Scout companion (narrated tour + verified Q&A)


Local Development

1. Backend (FastAPI)

cd backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env       # Add GEMINI_API_KEY, SUPABASE_URL, SUPABASE_KEY, ALLOWED_ORIGINS
uvicorn app.main:app --reload


Run tests and evaluations:

pytest
python -m eval.run_eval


2. Frontend (React + Vite)

cd frontend
npm install
cp .env.example .env       # Set VITE_API_URL=http://localhost:8000
npm run dev


3. Supabase Setup

Run backend/supabase.sql in your Supabase SQL Editor to create the threads table with Row-Level Security enabled.

Known Limitations (Stated Plainly)

Team-Authored Evals: Current evaluation sets verify regression safety, not real-world generalization. An independently labelled dataset is first on the roadmap.

Free-Tier Constraints: Render free-tier cold starts take ~1 minute, and Gemini quota limits can trigger keyword-only fallback mode.

Two Worlds Coverage: Currently supports website, app, and dashboard project types.

Browser & Heuristic Limits: Voice dictation requires Chrome-class browsers; client reply classification is heuristic (hedged replies mark as Unsure).

Roadmap

Independent Accuracy Benchmark (Weeks 1–2): Collect 100+ real client messages from our 23 survey practitioners and label them with two outside annotators.

Freelancer Accounts & Always-On Hosting (Weeks 2–4): Add Supabase Auth for account-level saved briefs and migrate off Render's free tier.

Client Delivery & Digital Sign-Off (Weeks 4–6): Send confirmation links via WhatsApp/email with reminders, capture timestamped sign-off, and export signed scopes as PDF.

Wider Domain & Language Coverage (Weeks 6–10): Expand Radar and Two Worlds to branding, e-commerce, and mobile, plus native Hindi and Telugu support.

Assumption-Backed Pricing Helper (Later): Turn Missing and Unclear items into structured quote ranges with explicit scope assumptions.
