# Front-end priorities 1–3 (v0.2 "Real Texts")

Front-end only. No changes to `src/routes/api/*`, `src/lib/vouch-engine.ts` or anything Kainat owns.

## 1. "Scan to text" QR code for desktop visitors
- New `ScanToText` card: QR code that opens Messages to +1 (415) 294-3539 with START pre-filled, plus the number written out in readable form.
- Shown next to the Text START button on the landing page (desktop only; phones keep the tap-to-text button).
- Also shown on the Try it page under the suggestion buttons ("Prefer real texts? Scan this").

## 2. 3-step seeker journey on the landing page
- New section right under the hero, before "How Vouch works":
  1. Text START to +1 (415) 294-3539
  2. Answer 3 quick texts — name, last school, last employer
  3. Paste a job link — we match you with an insider
- Each step shows a small sample text bubble so visitors see what to expect.
- To avoid repeating content, the existing 4-step "How Vouch works" band is trimmed to focus on what happens after (matching, consent, YES).

## 3. Trust & safety section
- Shared `TrustPromises` block with three cards: Strictly free (no fees, no bounties, text REPORT if asked for money), Verified insiders (work-email checked), Consent-first privacy (CV and contact shared only after YES).
- Replaces the existing three trust cards on the landing page and is added to the Become a referrer page.

## Technical details
- Add `qrcode.react` (client-rendered SVG, SSR-safe) and encode `smsStartHref()`.
- Add `SITE.linqNumberDisplay` ("+1 (415) 294-3539") in `src/lib/vouch-data.ts`; all copy reads from there.
- New files: `src/components/scan-to-text.tsx`, `src/components/trust-promises.tsx`.
- Edits: `src/routes/index.tsx`, `src/routes/try.tsx`, `src/routes/refer.tsx`.
- Check in the browser at desktop and mobile widths; update roadmap.md.
