import { createFileRoute } from "@tanstack/react-router";
import { isTestRuntime } from "@/lib/persistent-store";
import { checkRateLimit, getClientRateKey } from "@/lib/rate-limit";
import { getServerEnv } from "@/lib/server-env";
import {
  createReferrerVerificationToken,
  hashWorkEmail,
  hydrateVouchStore,
  persistVouchStore,
  registerReferrer,
  type RegisterReferrerInput,
  type VerificationMethod,
} from "@/lib/vouch-store";

type EmailSendResult = {
  sent: boolean;
  provider?: "brevo" | "resend";
};

async function trySendVerificationEmail(params: {
  toEmail: string;
  name: string;
  company: string;
  code: string;
  brevoApiKey?: string;
  resendApiKey?: string;
  fromEmail?: string;
  fetchImpl?: typeof fetch;
}): Promise<EmailSendResult> {
  const doFetch = params.fetchImpl ?? fetch;
  const subject = `Your Vouch verification code: ${params.code}`;
  const textBody = `Hi ${params.name},\n\nEnter this 6-digit code to verify your ${params.company} work email on Vouch:\n\n${params.code}\n\nThis code expires in 15 minutes.\n\nPrivacy note: We do not store your work email address. Once you verify, only your company domain and a one-way hash are kept — all referral requests go to your personal phone by text, never to your work inbox.\n\n— Vouch`;

  // 1. Prefer Brevo HTTP API when BREVO_API_KEY is configured (works to any corporate inbox without a custom domain)
  if (params.brevoApiKey) {
    try {
      const senderEmail = params.fromEmail ?? "noreply@vouch.app";
      const res = await doFetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": params.brevoApiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: { name: "Vouch", email: senderEmail },
          to: [{ email: params.toEmail, name: params.name }],
          subject,
          textContent: textBody,
        }),
      });
      if (res.ok) return { sent: true, provider: "brevo" };
    } catch {
      // Fall through to Resend or instant code fallback
    }
  }

  // 2. Resend HTTP API when RESEND_API_KEY is configured
  if (params.resendApiKey) {
    try {
      const fromHeader = params.fromEmail
        ? params.fromEmail.includes("<")
          ? params.fromEmail
          : `Vouch <${params.fromEmail}>`
        : "Vouch <onboarding@resend.dev>";
      const res = await doFetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromHeader,
          to: [params.toEmail],
          subject,
          text: textBody,
        }),
      });
      if (res.ok) return { sent: true, provider: "resend" };
    } catch {
      // Fall through cleanly
    }
  }

  return { sent: false };
}

export async function handleReferrersPost(
  request: Request,
  deps?: {
    brevoApiKey?: string;
    resendApiKey?: string;
    fromEmail?: string;
    signingSecret?: string;
    fetchImpl?: typeof fetch;
    nowMs?: number;
  },
): Promise<Response> {
  const clientKey = await getClientRateKey(request);
  const rl = await checkRateLimit({
    namespace: "referrer-signup",
    key: clientKey,
    limit: 15,
    windowSeconds: 3600,
    ...(deps?.nowMs !== undefined ? { nowMs: deps.nowMs } : {}),
  });
  if (!rl.allowed) {
    return Response.json(
      {
        ok: false,
        error: "Too many referrer registrations from this device. Please try again later.",
      },
      {
        status: 429,
        headers: {
          "cache-control": "no-store",
          "retry-after": String(rl.retryAfterSeconds),
        },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  if (!body || typeof body !== "object") {
    return Response.json(
      { ok: false, error: "Request body must be a JSON object." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  await hydrateVouchStore();

  const raw = body as Record<string, unknown>;

  // v0.6 Enterprise Compliance Guard: internal HR, recruiters, and hiring managers are
  // typically excluded from employee referral bonuses — route them to Talent Sourcing (/employers).
  const roleType = typeof raw["roleType"] === "string" ? raw["roleType"].trim().toLowerCase() : "";
  const isRecruiterOrHr =
    raw["isRecruiterOrHr"] === true ||
    roleType === "talent_sourcer" ||
    roleType === "recruiter_or_hr" ||
    roleType === "recruiter" ||
    roleType === "hr";
  if (isRecruiterOrHr) {
    return Response.json(
      {
        ok: true,
        complianceRedirect: true,
        redirectTo: "/employers",
        message:
          "Because internal HR, recruiters, and hiring managers are typically excluded from employee referral bonuses, Vouch routes Talent Sourcers and TA teams to our compliant Talent Sourcing Pilot at /employers instead.",
      },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  const rawEmail = typeof raw["email"] === "string" ? raw["email"].trim().toLowerCase() : "";
  const rawLinkedIn = typeof raw["linkedinUrl"] === "string" ? raw["linkedinUrl"].trim() : "";
  const explicitMethod: VerificationMethod | undefined =
    raw["verificationMethod"] === "linkedin"
      ? "linkedin"
      : raw["verificationMethod"] === "work_email"
        ? "work_email"
        : undefined;
  const method: VerificationMethod =
    explicitMethod ?? (rawLinkedIn && !rawEmail ? "linkedin" : "work_email");

  const input: RegisterReferrerInput = {
    name: typeof raw["name"] === "string" ? raw["name"] : "",
    company: typeof raw["company"] === "string" ? raw["company"] : "",
    phone: typeof raw["phone"] === "string" ? raw["phone"] : "",
    verificationMethod: method,
  };
  if (method === "linkedin") {
    input.linkedinUrl = rawLinkedIn;
  } else {
    input.email = rawEmail;
    if (rawEmail.includes("@")) {
      input.emailHash = await hashWorkEmail(rawEmail);
    }
  }
  if (typeof raw["role"] === "string") input.role = raw["role"];
  if (typeof raw["schools"] === "string" || Array.isArray(raw["schools"])) {
    input.schools = raw["schools"] as string | string[];
  }
  if (typeof raw["pastEmployers"] === "string" || Array.isArray(raw["pastEmployers"])) {
    input.pastEmployers = raw["pastEmployers"] as string | string[];
  }
  if (typeof raw["monthlyLimit"] === "number" || typeof raw["monthlyLimit"] === "string") {
    input.monthlyLimit = Number(raw["monthlyLimit"]);
  }

  const result = registerReferrer(input, deps?.nowMs);
  if (!result.ok) {
    return Response.json(
      { ok: false, error: result.error },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  // LinkedIn sign-up: queued as pending_review (never instant verified until reviewed!)
  if (result.referrer.verificationMethod === "linkedin") {
    await persistVouchStore();
    return Response.json(
      {
        ok: true,
        verified: false,
        status: "pending_review",
        verificationMethod: "linkedin",
        referrerId: result.referrer.id,
        company: result.referrer.company,
        companyDomain: result.referrer.companyDomain,
        ...(result.referrer.linkedinUrl ? { linkedinUrl: result.referrer.linkedinUrl } : {}),
        monthlyLimit: result.referrer.monthlyLimit,
        emailSent: false,
        zeroRetentionEmail: true,
        message:
          "Thanks! Your LinkedIn insider profile is pending quick review. You won't appear on /companies or receive candidate handoffs until approved.",
      },
      { status: 201, headers: { "cache-control": "no-store" } },
    );
  }

  // Work-email sign-up: persist zero-retention snapshot (emailHash only, never raw email)
  // + issue stateless HMAC-signed verificationToken (with OTP hashed, never plaintext!)
  await persistVouchStore();
  const verificationToken = await createReferrerVerificationToken(
    result.referrer,
    deps?.signingSecret,
  );

  // Never accidentally send real emails via env secrets during automated tests unless explicitly injected by test deps
  const inTest = isTestRuntime();
  const brevoApiKey = deps?.brevoApiKey ?? (inTest ? undefined : getServerEnv("BREVO_API_KEY"));
  const resendApiKey = deps?.resendApiKey ?? (inTest ? undefined : getServerEnv("RESEND_API_KEY"));
  const fromEmail = deps?.fromEmail ?? (inTest ? undefined : getServerEnv("VOUCH_FROM_EMAIL"));
  const emailResult = await trySendVerificationEmail({
    toEmail: rawEmail,
    name: result.referrer.name,
    company: result.referrer.company,
    code: result.referrer.verifyCode,
    ...(brevoApiKey ? { brevoApiKey } : {}),
    ...(resendApiKey ? { resendApiKey } : {}),
    ...(fromEmail ? { fromEmail } : {}),
    ...(deps?.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
  });

  // Security guarantee: NEVER return verificationCode in HTTP responses — even when emailSent is false!
  return Response.json(
    {
      ok: true,
      verified: false,
      verificationMethod: "work_email",
      zeroRetentionEmail: true,
      referrerId: result.referrer.id,
      verificationToken,
      company: result.referrer.company,
      companyDomain: result.referrer.companyDomain,
      status: "pending_verification",
      emailSent: emailResult.sent,
      ...(emailResult.provider ? { emailProvider: emailResult.provider } : {}),
    },
    { status: 201, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/referrers/")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => handleReferrersPost(request),
    },
  },
});
