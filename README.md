BriefReady

Know which unknowns will cost you money before you quote.

Every quote verified. Nothing invented. BriefReady turns messy, informal client messages into an evidence-backed project brief you can price—with verbatim proof for every displayed claim.

Live App: briefready-delta.vercel.app

Repository: github.com/sharonmedithi0304/briefready

Event: CodeAstra India 2026 · Team Stack Smugglers

Why BriefReady Exists

Freelancers and small teams receive project requirements through informal chat messages where critical scope, timeline, and budget details are vague or missing. Not all ambiguity carries the same cost: "modern" is a design preference that can wait until kickoff, whereas "quickly", "custom login", or uncounted pages can double engineering effort and break a flat-fee quote.

Research & directional context:

NaPiRE Industry Survey (228 companies): Incomplete requirements ranked as the #1 most frequently reported requirements engineering problem (Méndez Fernández et al., Empirical Software Engineering, 2017).

Early Practitioner Survey (n = 23, directional sample): 22/23 respondents reported that missing requirements caused extra work, delays, or disagreements; 19/23 valued flagging missing details, exact evidence, or vague terms; 14/23 would probably or definitely use an evidence-backed brief; and 9/23 only discovered missing details after development began. (Small directional sample; not presented as representative of all freelancers.)

Core Engineering Principle: "Gemini Proposes. Code Decides."

A standard LLM prompt can list generic questions and silently invent client agreements. BriefReady enforces a strict architectural boundary between probabilistic AI extraction and deterministic verification:

Candidate extraction only (Gemini API): Gemini returns schema-constrained JSON with proposed requirements and candidate quotes.

Fail-closed quote verification (verify.py): Deterministic Python code normalises Unicode/text and verifies every candidate quote against the raw client message using word-boundary span matching. Longest-first matching blocks confirmed sub-spans inside vague phrases (for example, "We need a custom login" cannot be promoted to "Login is confirmed"). Any unverified quote is discarded rather than displayed.

Deterministic risk scoring (rules.py): Ambiguity is scored in code—not by the model—across three dimensions and eight cross-category compound risk traps.

Human-controlled brief: Every displayed claim either traces to a verified quote or reads "To be confirmed". Freelancers can edit classifications and brief items while readiness re-scores live.

Live Features

1. Requirement Analysis & Fail-Closed Evidence

English & Hinglish support: Analyses pasted client requests or four instant saved samples (Bakery, Gym, Hinglish, Startup) across 10 requirement categories using 70+ English and Hinglish vague-term triggers.

Three-state classification: Marks every category as Confirmed, Unclear, or Missing.

Interactive span tracing: Hovering or clicking any requirement highlights the exact source span in the original client message and surfaces unclaimed text.

Live verifier proof ("Proof, not promises"): Lets users test any fabricated quote directly against the deterministic verifier and watch unverified claims get rejected.

2. Risk Intelligence & Visual Scope Exploration

Deterministic Risk Board: Visualises unknowns on a 3×3 scope-impact vs. pricing-dependency matrix alongside readiness and risk gauges.

Two Worlds preview: Compares what the client may picture against what the developer may build across 5 decision forks for supported website, app, and dashboard requests. Nothing enters the brief until explicitly chosen.

3D Scope Tower & Landing Experience: Interactive Three.js / React Three Fiber 3D scope stack (solid = settled, glass = unclear, outline = missing) plus a scroll-driven 3D landing page with a 2D mobile fallback.

Offline deterministic Scout companion: Guides users through open blockers without requiring extra LLM calls.

3. Clarification, Change Detection & Brief Management

Shareable Client Confirmation Links (/api/threads): Generates a private, login-free link where clients answer prioritised pre-quote questions directly. Replies are sorted into Answered, Unsure (hedged responses), and Open, updating readiness live.

Omission Radar (POST /api/radar): Classifies project type, flags missing domain essentials by High / Medium / Low severity with tailored questions, and cites verbatim quotes for already-covered items.

Scope-Change Detection (POST /api/compare-versions): Compares request versions for deadline, page-count, budget, and feature changes, pairs old and new quotes, and fires a deterministic "re-quote needed" warning on scope creep.

Client Reply Compare Loop & Brief Dashboard: Side-by-side before/after comparison (demonstrated by the saved Gym sample moving from 22% to 83% readiness as five unresolved categories are settled), browser-local dashboard supporting up to 20 briefs, one-click copy, and PDF export.

Readiness indicator note: The readiness percentage (such as the saved Gym sample's 22% → 83% change) is an indicative product readiness measure reflecting unresolved requirements settled in that sample—not a guarantee that a quote is safe or a measured real-world productivity gain.

Architecture & Tech Stack

Layer

Technology / Host

Responsibility

Frontend

React, Vite, TypeScript, Three.js (Vercel)

Scroll-driven 3D landing page (2D mobile fallback), Evidence workspace, Two Worlds, Risk Board, 3D Scope Tower, Client Reply, Radar, Dashboard, and offline Scout companion

Backend API

Python, FastAPI (Render)

Stateless request processing, rate limiting, and deterministic core modules (verify.py, rules.py, changes.py, radar.py, threads.py)

AI Extraction

Google Gemini API

Schema-constrained JSON candidate quote extraction only; never validates its own claims

Database

Supabase Postgres

Persists private client confirmation links and client-written JSONB answers with UTC timestamps (threads table)

Graceful Fallback

Deterministic keyword engine

Runs automatically with a visible limited-mode warning if the Gemini API key or database is unavailable; cold-start warm-up runs on page load

Deterministic Risk Rubric & Compound Rules

Each vague or unresolved requirement is scored deterministically on three 1–3 dimensions:

Scope impact (1–3)

Unverifiability (1–3)

Pricing dependency (1–3)

Risk Band

Combined Score

Meaning

High

7 or above

Must clarify before quoting

Medium

5–6

Clarify before locking scope

Low

4 or below

Safe to refine at kickoff

Eight cross-category compound risk rules:

Blind quote trap

Schedule vs. scope crunch

Expectation mismatch

Content blocker

Unbounded scope

Missing acceptance

Budget tension

Uncaptured scope

Core API Endpoints

Endpoint

Purpose

POST /analyze

Runs Gemini candidate extraction (or keyword fallback), deterministic quote verification, classification, and risk scoring

POST /verify

Checks candidate quotes against raw client text via fail-closed Unicode/word-boundary span verification

POST /risk-review

Re-scores risk and readiness live after freelancer edits to classifications or the brief

GET /rubric

Returns the deterministic risk rubric definition

POST /api/compare-versions

Compares brief versions for scope creep and pairs old vs. new quotes

POST /api/radar

Classifies project type and flags domain-specific omissions by severity

POST /api/threads

Creates and manages private, 7-day-expiring client confirmation links in Supabase

GET /health

Health check and backend warm-up endpoint

Testing & Benchmark Verification

All 54 automated backend tests pass, covering quote verification, API endpoints, Hinglish span alignment, risk rules, omission radar, and scope-change detection.

Evaluation Suite

Sample Size

Measured Result

Vague-term detection

20 requests

Precision 1.00 / Recall 1.00

Budget & deadline extraction

20 requests

Accuracy 1.00

Omission radar

24 requests

Type accuracy 1.00 / High-missing P & R 1.00

Scope-change detection

20 version pairs

Precision & Recall 1.00 / Scope-creep accuracy 1.00

Methodological note: These evaluation sets were authored by the engineering team to validate deterministic correctness and regression safety; benchmarking on an independent externally labelled dataset is the planned next step. Passing tests verify engineering reliability, not real-world freelancer productivity.

Privacy, Security & AI Disclosure

Local brief storage: Saved briefs in the dashboard (up to 20) are retained locally in the user's browser (localStorage).

Shareable client links (Supabase): Private confirmation links and client-written JSONB answers are stored in the Supabase threads table with Row-Level Security (RLS) enabled and no public policy, protected by a random public link ID, a separate owner key, and automatic 7-day link expiry.

External AI processing: When Gemini candidate extraction runs, submitted request text is transmitted to the Gemini API for processing. API keys and database secrets are kept strictly server-side on Render.

AI disclosure: Gemini proposes candidate quotes at runtime while deterministic code verifies every quote and decides every status and verdict. AI coding assistants (including Claude) were used during development.

Local Development

Prerequisites

Python 3.10+

Node.js 18+

Optional: Gemini API key and Supabase project credentials (without them, the backend runs in deterministic limited-mode fallback with a visible warning)

1. Backend (FastAPI)

cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt


Configure environment variables in .env:

GEMINI_API_KEY=your_gemini_api_key
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key


Run the API server and test suite:

uvicorn main:app --reload
pytest


2. Frontend (React + Vite)

cd frontend
npm install
npm run dev


Set VITE_API_BASE_URL to point to your local FastAPI server (for example, http://localhost:8000).

Team Stack Smugglers

Medithi Sharon — Team Lead (Product direction and research)

Vakapalli Sathvika — Frontend (UI and UX)

Narendira Kumar S V — Backend & QA (Verification pipeline, FastAPI/Supabase backend, and 54-test suite)
