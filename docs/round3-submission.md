# BriefReady: Round 3 submission pack (Team Stack Smugglers)

Live project: https://briefready-delta.vercel.app/
Source: https://github.com/sharonmedithi0304/briefready
Deadline: Mon 14 Dec 2026, 23:59 IST (target: submit by 18:00).

## 1. Completed improvements (paste into the form)
1. **Contradiction and scope-change detection across versions.** A later client message is compared with the first. Deadline, page count, budget and feature changes are found, each with the old and new quote, and a Scope creep warning tells the freelancer to re-quote. Deterministic, no AI in the verdict.
2. **Project-type omission radar.** The request is classified by project type and checked against what that type usually needs. Anything the client never said is listed with severity and a ready question. Anything they did say shows the proving quote.
3. **Shareable client confirmation page.** A private 7-day link, no client account. Answers are stored in Postgres (Supabase) behind two random tokens and row-level security. The freelancer presses Check replies to see Answered, Hedged and Open counts and the readiness score rise.

Also shipped: a new landing page (one 3D scene: a lens verifies the client message, claims sort into Confirmed / Unclear / Missing, hollow blocks show what the client never said; click one to answer it), one status colour system across the app, dictation into the request box, a Scout companion that explains the screen from verified data only.

## 2. Technical details
- Backend: FastAPI + httpx + pydantic on Render. Frontend: React 18 + Vite + TypeScript + Three.js on Vercel. Storage: Supabase Postgres (table `threads`).
- Fail-closed pipeline: Gemini only proposes quotes; `verify.py` checks every quote against the original text with exact Unicode spans; status and risk come from fixed rules (`rules.py`, `radar.py`, `changes.py`). Nothing the model says can become Confirmed.
- Client links: public id for the client, separate owner key (header `X-Owner-Key`) for the freelancer, 7-day expiry, constant-time key comparison, length limits, rate limiting.
- Resilience: keyword rules mode if Gemini is unavailable (labelled on screen); temporary storage if Supabase is unavailable (labelled on screen); 2D landing fallback for mobile, reduced motion and no WebGL; 3D renders only while visible.

## 3. Testing notes
- Backend: `cd backend && python -m pytest` runs 54 tests (verification, risk rubric, engine, API, hardening against prompt injection, radar, version changes, client threads).
- Evaluation sets in `backend/eval` (`python -m eval.run_eval`): vague terms P/R 1.00 on 20 requests; radar type accuracy 1.00 and high-missing P/R 1.00 on 24 requests; version changes P/R 1.00, scope-creep accuracy 1.00 on 20 pairs. These sets were written by our team, so they show regression safety, not generalisation. CI fails below 0.90.
- Frontend: TypeScript strict compile and production build on every change; headless-browser checks of the landing scroll, the five-step rail, click-to-answer, tooltips and the client page; checks at 1500x860 and a short 1366x650 laptop screen.
- Live end-to-end: create a client link, answer on a second device, confirm the row appears in Supabase `threads`, press Check replies and see readiness rise.
- Known limits: free-tier cold start (about 1 minute); Gemini quota (keyword fallback shown); demo samples are saved results labelled "Saved sample"; browser speech recognition needs Chrome-class browsers.

## 4. AI tools disclosure
Gemini API (runtime extraction). Claude (code generation and review, with team review and testing). Libraries: FastAPI, httpx, pydantic, React, Vite, Three.js, Supabase. Fonts: Inter, Space Grotesk.

## 5. Team contributions (each member files their own entry, rules 17-18)
Template, one per member. Replace the bracketed parts with what you really did and can explain:

> **[Name], [role]**
> What I built or owned: [for example: client confirmation page, Supabase setup, testing the live link end to end]
> What I tested or verified myself: [specific checks, dates]
> Decisions I made or argued for: [one or two]
> What I can explain in the Q&A: [feature or file]

Starting points (edit to be true):
- Medithi Sharon (Lead): product direction, Round 3 scope, Supabase and Render setup, live testing, submission.
- Vakapalli Sathvika: [your part]
- Triveni Mannem: [your part]
- Narendira Kumar S V: [your part]

## 6. Demo script (about 80 seconds, laptop, Chrome)
Before: open the live site in a fresh incognito window 2 minutes early so Render is awake. Phone ready with Chrome. Supabase `threads` table open in a second tab, `owner_key` column hidden.

1. (0-10s) Landing. Say: "Clients send messy requests. Freelancers quote on guesses. BriefReady checks every claim against the client's own words." Press Watch the lens work.
2. (10-30s) While the lens scans: "Every highlighted phrase is verified in code against the original text. Anything the client never said is a hollow block." Hover "Rs. 25000" to show the verified character range. Point at the verdict: Do not quote blind, 22% ready.
3. (30-40s) Click a hollow block (Definition of done), type an answer, show the block solidify and the percentage rise. Say: "In real life the client does this."
4. (40-60s) Press See the brief. Open Risk board or Evidence for one card. Then Client reply: create the link, open it on the phone, answer two questions, Send.
5. (60-75s) Supabase tab: refresh, show the `answers` cell filled. Back in the app: Check replies, readiness rises.
6. (75-80s) Versions: paste "Move launch to 2 January 2027, 7 pages, chatbot." Show Scope creep warning. Close: "Nothing is invented. Every claim has a quote, and changes trigger a re-quote."

If something fails live: say it plainly, switch to the Gym saved sample, and show the Supabase rows you already created. Do not retry more than once.

## 7. Judge Q&A (short answers)
- **Does the AI decide what is confirmed?** No. It only proposes quotes. Code verifies each one; a quote not in the text is rejected.
- **Are your accuracy numbers real?** They are on sets our team labelled, so they show regression safety. We say so in the README. Independent labelling is future work.
- **What data do you store?** Request text is not stored. Only client answers on a confirmation link, for 7 days, behind random tokens with row-level security.
- **What if Gemini is down?** Keyword mode runs and says so on screen.
- **What is new in Round 3?** Version changes and scope-creep warnings, the omission radar, and the client confirmation page with real storage.

## 8. Final checklist (Mon 14 Dec)
- [ ] Merge the UI branches and test the live site in incognito on laptop and phone.
- [ ] Confirm the Gemini key was rotated in Render and nothing secret is in the repo.
- [ ] Delete test rows in Supabase `threads`.
- [ ] Each teammate files their own contribution entry.
- [ ] Submit by 18:00 (deadline 23:59 IST, no late window).
