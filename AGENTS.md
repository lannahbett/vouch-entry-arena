# AGENTS.md

- Site content, sample data and the sample chat engine live in `src/lib/vouch-data.ts`; why: one place for the front-end teammate to edit copy and for the backend teammate to swap samples for real data.
- Backend endpoints (`/api/health`, `/api/turns`, `/api/brain`) are owned by the backend teammate; front-end pages fetch them client-side and fall back to clearly labelled sample data; why: the site must work before the backend lands.
- The Text START button number is `SITE.linqNumber` in `src/lib/vouch-data.ts`; why: single source for the Linq number.
- Shared chrome (header/footer) is rendered in `src/routes/__root.tsx` from `src/components/site-chrome.tsx`.
- Real (non-sample) companies live in `REAL_COMPANIES`, separate from `SAMPLE_COMPANIES`; why: the backend engine and its tests read `SAMPLE_COMPANIES`, so real names must not change matching.
- FAQ content lives in `FAQ` in `src/lib/vouch-data.ts` and renders through `src/components/faq.tsx` (full list on `/faq`, single groups on home and `/refer`); why: one copy of each answer.

- Fit report previews use `SAMPLE_FIT_REPORT` and `sampleFitTips()` in `src/lib/vouch-data.ts`, rendered by `src/components/fit-report.tsx`; why: the pricing preview and offline chat must show the same clearly labelled example without modifying the live AI engine.
- Connector badges use `src/components/connector-badge.tsx`; Founding Connector applies only to `REAL_COMPANIES`, and sample badges are labelled; why: sign-up recognition must not imply employer endorsement or unmeasured performance.
