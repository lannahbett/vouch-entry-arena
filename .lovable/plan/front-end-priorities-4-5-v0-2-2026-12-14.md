# Front-end priorities 4–5 (v0.2)

Front-end only; nothing Kainat owns changes.

## 4. Polish the Become a referrer page
- Add a "What it's like" strip under the YES / FLAG / NO list:
  - At most 2 requests a month
  - Review each candidate by text, one-tap YES / FLAG / NO
  - No spam, no cold messages, stop any time by texting STOP
- Form tweaks:
  - Work email hint: "We only use your company domain to verify you work there."
  - Rename "Schools you studied at" to "Alumni networks (schools)" with a short hint
  - Add an optional "Team or role" field
- Keep the "Preview — sign-up opens in v0.3" label; nothing is saved yet.

## 5. v0.2 changelog entry
- Add on top of `CHANGELOG` in `src/lib/vouch-data.ts`:
  - v0.2 — "Real Texts" — December 14, 2026
  - Real Linq number +1 (415) 294-3539 is live
  - Scan-to-text QR code for desktop visitors
  - 3-step "Get started" guide on the home page
  - Trust & safety promises on the home and referrer pages
  - Clearer referrer page: request limits and verification note

## Technical details
- Edits: `src/routes/refer.tsx`, `src/lib/vouch-data.ts`, `roadmap.md`.
- Check both pages in the browser at desktop and phone widths.
