import { createFileRoute, Link } from "@tanstack/react-router";
import { PageIntro } from "@/components/sample-badge";

export const Route = createFileRoute("/terms")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Terms of Service — Vouch" },
      {
        name: "description",
        content:
          "Vouch terms of service: free job-seeker referrals, corporate referral policy compliance, and acceptable use.",
      },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-14">
      <PageIntro eyebrow="Terms" title="Terms of Service">
        Plain-English rules that keep Vouch fair, compliant, and safe for job seekers, employee
        insiders, and in-house Talent Sourcing teams.
      </PageIntro>

      <div className="mt-10 space-y-8 text-sm leading-relaxed text-muted-foreground">
        <section>
          <h2 className="font-display text-xl font-semibold text-foreground">
            1. Referrals are always free — no pay-to-play
          </h2>
          <p className="mt-2">
            Job seekers never pay to request or receive a referral, and Vouch never pays referrers
            for submissions. Buying optional coaching (when available) never changes referral
            matching or insider decisions. If anyone asks you to pay for a referral, text{" "}
            <strong>REPORT</strong> immediately.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-foreground">
            2. Corporate referral policy compliance
          </h2>
          <p className="mt-2">
            Employee insiders who choose to refer a candidate (YES) submit them through their
            employer's own official referral portal (such as Workday, SuccessFactors, or Taleo) and
            follow their company's internal referral bonus rules. Internal HR, recruiters, and
            hiring managers who are excluded from referral bonuses should use{" "}
            <Link to="/employers" className="font-medium text-primary underline">
              Talent Sourcing mode
            </Link>{" "}
            instead.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-foreground">
            3. No hiring guarantees
          </h2>
          <p className="mt-2">
            Vouch facilitates warm introductions and AI CV fit feedback. Fit scores are
            informational estimates only and do not guarantee an interview, referral, or job offer.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-foreground">
            4. Acceptable use &amp; SMS consent
          </h2>
          <p className="mt-2">
            By texting START or registering a phone number, you agree to receive Vouch service texts
            (at most 1–2 candidate requests per month for insiders). Message and data rates may
            apply. Text <strong>STOP</strong> to opt out or <strong>DELETE</strong> to erase your
            data at any time. Impersonating an employee of a company you do not work for is strictly
            prohibited.
          </p>
        </section>
      </div>
    </div>
  );
}
