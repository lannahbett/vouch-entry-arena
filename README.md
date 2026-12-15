# Vouch — job referrals, one text away

**Problem.** Referrals get candidates noticed, but people without insider networks can't find someone to vouch for them. Cold outreach rarely works and sharing a CV with strangers feels unsafe.

**What Vouch does.** A seeker texts a job link. Vouch reads the role, estimates fit, finds a *verified* employee who shares a school or past employer, and sends them a short request. The employee replies **YES**, **FLAG** (forward to recruiter) or **NO**. Contact details and the CV stay private until YES.

## Capabilities (v0.1)
- Landing page with an iMessage **Text START** deep link
- Connector companies list — where a referral is possible today
- Browser simulator of the full conversation (for Android users and judges)
- Redacted live mirror of the five latest turns (`GET /api/turns`, with sample fallback)
- Referrer sign-up and optional seeker profile (previews)
- Public changelog, updated daily
- FAQ page answering the questions seekers and referrers ask most, including exactly how a work email is used

## Architecture
```text
iMessage (Linq) ──webhook──▶ POST /api/brain ──▶ matching + AI fit ──▶ replies
                                   │
Website (this repo) ◀── GET /api/turns, /api/health
```
- **Front-end:** TanStack Start + React 19, Tailwind CSS v4, deployed on Cloudflare Workers.
- **Logic & AI:** conversation state, Linq HMAC verification, matching and fit assessment, built in parallel and pushed to the same repository.

## Setup
```bash
bun install
bun run dev      # http://localhost:8080
bunx vitest run  # tests
```
Secrets (Linq key, `MS_INGEST_KEY`) are stored as server-side secrets, never in code.

## Limitations
- v0.1 uses clearly labelled sample companies, referrers and conversations.
- Real texting requires an iPhone (iMessage); others use the web simulator.
