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

## Limitations
- A verified quote does not prove the AI chose the right category, so every label is editable.
- Rate limiting is basic and in memory.
- Nothing is stored by this app. Gemini's data terms apply to submitted text.

## Disclosures
Gemini API for extraction. Initial code base generated with Claude (AI assistance). Libraries: FastAPI, HTTPX, React, Vite, Three.js, React Three Fiber. Fonts: Inter and Space Grotesk (Google Fonts).
