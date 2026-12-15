# Vouch — job referrals, one text away

**Problem.** Referrals get candidates noticed, but people without insider networks can't find someone to vouch for them. Cold outreach rarely works and sharing a CV with strangers feels unsafe.

**What Vouch does.** A seeker texts a job link. Vouch reads the role, estimates fit, finds a *verified* employee who shares a school or past employer, and sends them a short request. The employee replies **YES**, **FLAG** (forward to recruiter) or **NO**. Contact details and the CV stay private until YES.

## Capabilities
- Landing page with an iMessage **Text START** deep link
- Connector companies list — where a referral is possible today
- Browser simulator of the full conversation (for Android users and judges)
- Redacted live mirror of the five latest turns (`GET /api/turns`, with sample fallback)
- Work-email and LinkedIn referrer sign-up; optional seeker profile preview
- Public changelog, updated daily
- FAQ page answering the questions seekers and referrers ask most, including exactly how a work email is used

- v0.5 sample fit reports on Pricing and Try it: three strengths, two improvement areas, one CV suggestion
- Three clear entry points (job seeker, employee, employer): role-first menu, a role picker on the home page and Try it, and a For employers page
- Clearly labelled Pro Fit Pack purchase preview and a single plain verified-referrer tag on the companies list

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
- Sample companies, conversations and v0.5 fit reports are labelled simulations; sample scores are illustrative, not hiring probabilities.
- Pro purchase preview does not accept payments or unlock paid coaching; live checkout and full AI reports require integration with the backend.
- Real texting uses Linq SMS/iMessage; the browser simulator offers a no-phone alternative.
