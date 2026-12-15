
<div align="center">

# BriefReady

### Know which unknowns will cost you money before you quote.

**Turn informal client messages into evidence-backed project briefs — without letting AI invent agreement.**

[![Live App](https://img.shields.io/badge/LIVE_APP-briefready--delta.vercel.app-10B981?style=for-the-badge&logo=vercel&logoColor=white)](https://briefready-delta.vercel.app/)
[![Frontend](https://img.shields.io/badge/Frontend-React_%2B_Vite-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Backend](https://img.shields.io/badge/Backend-FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Tests](https://img.shields.io/badge/Backend_Tests-57_passing-10B981?style=for-the-badge)](#testing--evaluation)

[**Launch BriefReady ↗**](https://briefready-delta.vercel.app/) · [Repository](https://github.com/sharonmedithi0304/briefready)

</div>

---

## The problem is not the quote. It is everything the client forgot to say.

A message like *"Need a modern website quickly. We'll send photos later. Can you give us a price?"* looks simple — until the page count, content ownership, deadline, budget, hosting, and definition of done become expensive assumptions.

BriefReady helps freelancers and small teams inspect those unknowns **before committing to a price or scope**.

> [!IMPORTANT]
> **Proof, not promises.** A claim is only `Confirmed` when its evidence can be verified against the client's original message. Anything unsupported stays `Unclear`, `Missing`, or **To be confirmed**.

## What BriefReady does

### 01 / Verify the request

- Analyse English and Hinglish client messages across **10 requirement categories**.
- Classify each item as `Confirmed`, `Unclear`, or `Missing`.
- Attach exact source quotes and character spans to supported claims.
- Highlight the matching source text when a requirement is selected or hovered.
- Reject fabricated or unsupported quotes through deterministic verification.
- Detect vague terms such as *modern*, *ASAP*, and *jaldi* using **70+ English and Hinglish triggers**.
- Keep a price request separate from a confirmed client budget.

### 02 / Expose the risks hiding in the brief

- Score ambiguity using a published, deterministic rubric.
- Evaluate scope impact, unverifiability, and pricing dependency.
- Surface **eight compound risk patterns**, including blind quote traps, schedule-vs-scope crunches, content blockers, and unbounded scope.
- Prioritise clarification questions by risk instead of treating every unknown equally.
- Show a quote-readiness verdict: `Do not quote blind`, `Clarify before quoting`, or `Safe to quote`.

### 03 / Find omissions before development starts

- Classify the project type and check it against a relevant requirements checklist.
- Flag missing essentials with `High`, `Medium`, or `Low` severity.
- Generate ready-to-send questions for each omission.
- Show source evidence for requirements the client has already mentioned.

### 04 / Catch scope changes between messages

- Compare a follow-up request with the previous version.
- Detect changes to deadlines, page counts, budgets, and features.
- Display old and new evidence side by side.
- Trigger a deterministic **re-quote needed** warning when scope expands without a matching budget or deadline change.

### 05 / Bring the client into the loop

- Generate a private, shareable client confirmation link.
- Let clients answer prioritised questions without creating an account.
- Store answers in Supabase with UTC timestamps.
- Classify responses as `Answered`, `Unsure`, or `Open`.
- Re-check the request and update the brief's readiness after client replies.

### 06 / Keep the workflow usable

- Brief Dashboard with browser-local storage for up to **20 briefs**.
- Evidence View, Risk Board, Two Worlds, Omission Radar, and Client Reply views.
- Two Worlds preview for supported website, app, and dashboard requests.
- Interactive 3D Scope Tower: solid blocks represent confirmed scope, glass blocks represent unclear scope, and outlined blocks represent missing scope.
- Voice dictation with a mandatory review step before submission.
- Offline Scout companion that answers from verified brief data without extra LLM calls.
- One-click copy and PDF export.
- Saved examples: Bakery, Gym, Hinglish, and Startup.

## The engineering principle

### Gemini proposes. Code decides.

BriefReady deliberately separates probabilistic extraction from deterministic verification.

```mermaid
flowchart LR
    A[Original client message] --> B[Gemini candidate extraction]
    B --> C[Schema-constrained candidate quotes]
    C --> D[Deterministic quote verifier]
    A --> D
    D --> E{Exact evidence found?}
    E -->|Yes| F[Verified source span]
    E -->|No| G[Discard unsupported claim]
    F --> H[Rules engine]
    G --> H
    H --> I[Status + risk + readiness]
    I --> J[Human review and client confirmation]
```

1. **Candidate extraction — Gemini:** produces schema-constrained JSON containing proposed requirements and candidate quotes. It does not decide whether a claim is confirmed.
2. **Evidence verification — `verify.py`:** normalises text and checks candidate quotes against the original request using Unicode-aware matching and character spans. Unsupported quotes are rejected.
3. **Classification — `rules.py`:** deterministic rules assign `Confirmed`, `Unclear`, or `Missing` status.
4. **Risk evaluation — `engine.py`:** applies the published rubric and compound-risk rules in code.
5. **Human control:** freelancers can edit the brief, review evidence, and ask the client to resolve open questions.

The model can suggest a quote. **It cannot manufacture proof.**

## Architecture

```mermaid
flowchart LR
    U[Freelancer / Client] --> V[Vercel · React + Vite]
    V -->|HTTPS| R[Render · FastAPI]
    R -->|Candidate extraction only| G[Google Gemini API]
    R -->|Private client links + answers| S[Supabase Postgres]
    R -->|Verified brief + risk results| V
```

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React 18, Vite, TypeScript, Three.js / React Three Fiber | Interactive workspace, evidence views, 3D landing experience, mobile fallback |
| Backend | Python, FastAPI on Render | API, extraction orchestration, verification, rules, radar, version comparison, client threads |
| AI extraction | Google Gemini API | Schema-constrained candidate quote extraction only |
| Database | Supabase Postgres | Private client confirmation links and client-written answers |
| Fallback | Deterministic keyword engine | Keeps core analysis available in visibly labelled limited mode when AI/database services are unavailable |
| Hosting | Vercel + Render | Frontend and backend deployment |

### Request lifecycle

```text
Client message
    │
    ▼
FastAPI  ──► Gemini candidate extraction
    │                    │
    │◄──── candidate JSON┘
    ▼
Exact quote verification
    ▼
Deterministic classification + risk rules
    ▼
Evidence-backed brief + clarification questions
    │
    ├──► Scope-change comparison
    ├──► Project-type omission radar
    └──► Supabase client confirmation link
```

## Risk model

Each vague or unresolved requirement is scored across three dimensions, each rated from **1–3**:

- **Scope impact** — how much the unknown can change the work.
- **Unverifiability** — how difficult it is to confirm what the client means.
- **Pricing dependency** — how strongly the unknown affects estimation.

| Risk band | Combined score | Interpretation |
|---|---:|---|
| **High** | 7+ | Must clarify before quoting |
| **Medium** | 5–6 | Clarify before locking scope |
| **Low** | 4 or below | Can be refined at kickoff |

The engine also evaluates eight compound patterns: blind quote trap, schedule-vs-scope crunch, expectation mismatch, content blocker, unbounded scope, missing acceptance, budget tension, and uncaptured scope.

## API surface

The deployed FastAPI service exposes **11 endpoints**. Key documented routes include:

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/analyze` | Candidate extraction, evidence verification, classification, and risk scoring |
| `POST` | `/api/verify` | Verify candidate quotes against original client text |
| `POST` | `/api/risk-review` | Recalculate risk and readiness after edits |
| `GET` | `/api/rubric` | Return the deterministic risk rubric |
| `POST` | `/api/compare-versions` | Detect scope changes between request versions |
| `POST` | `/api/radar` | Detect project-type omissions |
| `POST` | `/api/threads` | Create shareable client confirmation links (paired with `GET /api/threads/{tid}`, `POST /api/threads/{tid}/answers`, and `GET /api/threads/{tid}/owner`) |
| `GET` | `/api/health` | Health check and backend warm-up |

## Testing & evaluation

<p align="center">
  <img src="https://img.shields.io/badge/Automated_backend_tests-57_passing-10B981?style=for-the-badge" alt="57 automated backend tests passing" />
  <img src="https://img.shields.io/badge/Evaluation_suites-3-7C3AED?style=for-the-badge" alt="3 evaluation suites" />
</p>

| Evaluation suite | Team-authored sample | Reported result |
|---|---:|---:|
| Requirement extraction (vague terms, budget, deadline) | 20 + 20 requests | Vague-term precision / recall 1.00; budget and deadline accuracy 1.00 |
| Omission radar | 24 requests | Type accuracy 1.00; high-severity missing-item precision and recall 1.00 |
| Scope-change detection | 20 version pairs | Precision, recall, and scope-creep accuracy 1.00 |

> [!NOTE]
> These evaluation sets were authored by the engineering team. The results demonstrate that the implemented rules behave as expected on the team's test cases; they do **not** establish independent real-world accuracy or measured freelancer productivity. An independently labelled benchmark is a planned next step.

## Privacy, security & AI disclosure

- **Local briefs:** dashboard briefs are stored in the user's browser using `localStorage` (up to 20 briefs).
- **Client confirmation data:** private links and client-written answers are stored in the Supabase `threads` table with Row-Level Security enabled, a random public link ID, a separate owner key, and a 7-day expiry.
- **External AI processing:** when Gemini extraction is used, the submitted client request text is transmitted to the Gemini API for processing.
- **Secrets:** Gemini and database credentials are kept server-side in Render environment variables.
- **Fallback behaviour:** if the AI key or database is unavailable, the backend uses its deterministic limited-mode fallback and indicates that state in the product.

## Run locally

### Prerequisites

- Python 3.10+
- Node.js 18+
- Git
- **Optional:** Gemini API key (without it, deterministic keyword rules run cleanly offline) and Supabase project credentials (without them, local SQLite storage is used automatically)

### 1. Clone the repository

```bash
git clone https://github.com/sharonmedithi0304/briefready.git
cd briefready
```

### 2. Backend (`http://localhost:8000`)

```bash
cd backend
python -m venv .venv

# Windows (PowerShell / CMD)
.venv\Scripts\activate

# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
```

*(Optional)* Copy `backend/.env.example` to `backend/.env` if you want Gemini AI extraction or Supabase Postgres instead of local defaults:

```env
GEMINI_API_KEY=your_gemini_api_key
ALLOWED_ORIGINS=http://localhost:5173
# Optional (uses local SQLite automatically when omitted; run backend/supabase.sql once if enabled):
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_KEY=your_supabase_service_role_key
```

Run the backend test suite (optional) and start the API server:

```bash
pytest
uvicorn app.main:app --reload
```

Confirm the API is up at `http://localhost:8000/api/health`.

### 3. Frontend (`http://localhost:5173`)

In a second terminal from the repository root:

```bash
cd frontend
npm install
```

*(Optional)* Copy `frontend/.env.example` to `frontend/.env` (`VITE_API_URL` defaults to `http://localhost:8000` automatically when omitted):

```env
VITE_API_URL=http://localhost:8000
```

Start the development server:

```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

## Known limitations

- The current evaluation sets are team-authored; independent external validation is still needed.
- Render free-tier cold starts can delay the first backend request.
- Gemini quota limits can trigger deterministic keyword-only fallback mode.
- Two Worlds currently covers website, app, and dashboard project types.
- Voice dictation depends on browser speech-recognition support.
- Client reply classification uses heuristics to identify hedged responses as `Unsure`.
- Readiness is an **indicative product measure**, not a guarantee that a quote is safe or a measured productivity gain.

## Roadmap

| Priority | Next engineering milestone | Intended outcome |
|---|---|---|
| `01` | Independent benchmark with 100+ real client requests and dual annotation | Measure generalisation, false confirmations, and evidence alignment beyond team-authored tests |
| `02` | Persistent freelancer accounts and project workspaces | Move beyond browser-local brief storage and preserve project history across devices |
| `03` | Stronger client sign-off and scope-change records | Make approvals and revisions easier to review and audit |
| `04` | Broader project-type and multilingual coverage | Extend omission checks and improve mixed-language request handling |
| `05` | Explainable quote ranges | Connect verified requirements, unresolved assumptions, and dependencies to transparent estimate scenarios |

*Roadmap items are planned directions, not shipped capabilities.*

## Team Stack Smugglers

| Contributor | Focus |
|---|---|
| **Medithi Sharon** · Team Lead | Product direction and research |
| **Vakapalli Sathvika** | Frontend, UI, and UX |
| **Narendira Kumar S V** | Backend, verification pipeline, FastAPI / Supabase, and QA |

---

<div align="center">

### Clarity before commitment.

**BriefReady — know what you are agreeing to build before you agree to build it.**

[Open the live application](https://briefready-delta.vercel.app/) · [Explore the repository](https://github.com/sharonmedithi0304/briefready)

</div>
