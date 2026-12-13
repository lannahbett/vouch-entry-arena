# AGENTS.md

- Site content, sample data and the sample chat engine live in `src/lib/vouch-data.ts`; why: one place for the front-end teammate to edit copy and for the backend teammate to swap samples for real data.
- Backend endpoints (`/api/health`, `/api/turns`, `/api/brain`) are owned by the backend teammate; front-end pages fetch them client-side and fall back to clearly labelled sample data; why: the site must work before the backend lands.
- The Text START button number is `SITE.linqNumber` in `src/lib/vouch-data.ts`; why: single source for the Linq number.
- Shared chrome (header/footer) is rendered in `src/routes/__root.tsx` from `src/components/site-chrome.tsx`.
