import { createFileRoute, Link } from "@tanstack/react-router";
import { PageIntro } from "@/components/sample-badge";

export const Route = createFileRoute("/privacy")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Privacy Policy — Vouch" },
      {
        name: "description",
        content:
          "How Vouch protects job seekers, employee insiders, and Talent Sourcing teams with zero-retention work emails, consent-gated referrals, and instant DELETE.",
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-14">
      <PageIntro eyebrow="Trust & privacy" title="Privacy Policy">
        Vouch is built so both job seekers and employee insiders can connect without risking their
        work inbox, personal phone, or employer compliance.
      </PageIntro>

      <div className="mt-10 space-y-8 text-sm leading-relaxed text-muted-foreground">
        <section>
          <h2 className="font-display text-xl font-semibold text-foreground">
            1. Zero-retention corporate work emails
          </h2>
          <p className="mt-2">
            When an employee verifies with a work email, we send one 6-digit verification code and
            immediately discard the raw work email address. We store only a one-way SHA-256 hash and
            company domain. All referral requests go to your personal phone by text — never to your
            work inbox.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-foreground">
            2. Consent-gated candidate details
          </h2>
          <p className="mt-2">
            Before an insider replies YES, they see only a short, anonymized summary (shared school
            or past employer, role, and fit points). Candidate contact details are never exposed on
            public Fit Cards, Live Mirror turns, or Talent Sourcing FLAG links. YES handoff links
            automatically expire after 7 days.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-foreground">
            3. CV PDFs are never stored
          </h2>
          <p className="mt-2">
            When you upload or text a PDF CV for a Smarter Fit review, Vouch reads your skills and
            highlights in memory and discards the raw PDF bytes immediately.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-foreground">
            4. Privacy-safe site analytics
          </h2>
          <p className="mt-2">
            We count anonymous visits using a one-way daily hash and country-level region headers.
            We never store raw IP addresses, sell user data, or run third-party ad trackers.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-foreground">
            5. Instant opt-out &amp; permanent deletion
          </h2>
          <p className="mt-2">
            Text <strong>STOP</strong> anytime to pause texts, or text <strong>DELETE</strong> to
            permanently erase your seeker profile, CV summary, referrer registration, and
            conversation state. You can also manage your profile at{" "}
            <Link to="/profile" className="font-medium text-primary underline">
              /profile
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
