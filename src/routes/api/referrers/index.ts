import { createFileRoute } from "@tanstack/react-router";
import { getServerEnv } from "@/lib/server-env";
import {
  createReferrerVerificationToken,
  hydrateVouchStore,
  persistVouchStore,
  registerReferrer,
  type RegisterReferrerInput,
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
  const textBody = `Hi ${params.name},\n\nEnter this 6-digit code to verify your ${params.company} work email on Vouch:\n\n${params.code}\n\nThis code expires in 15 minutes.\n\n— Vouch`;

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
  const input: RegisterReferrerInput = {
    name: typeof raw["name"] === "string" ? raw["name"] : "",
    email: typeof raw["email"] === "string" ? raw["email"] : "",
    company: typeof raw["company"] === "string" ? raw["company"] : "",
    phone: typeof raw["phone"] === "string" ? raw["phone"] : "",
  };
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

  // Persist to KV/Upstash/Supabase if configured + always issue a stateless HMAC-signed verificationToken
  await persistVouchStore();
  const verificationToken = await createReferrerVerificationToken(
    result.referrer,
    deps?.signingSecret,
  );

  const brevoApiKey = deps?.brevoApiKey ?? getServerEnv("BREVO_API_KEY");
  const resendApiKey = deps?.resendApiKey ?? getServerEnv("RESEND_API_KEY");
  const fromEmail = deps?.fromEmail ?? getServerEnv("VOUCH_FROM_EMAIL");
  const emailResult = await trySendVerificationEmail({
    toEmail: result.referrer.email,
    name: result.referrer.name,
    company: result.referrer.company,
    code: result.referrer.verifyCode,
    ...(brevoApiKey ? { brevoApiKey } : {}),
    ...(resendApiKey ? { resendApiKey } : {}),
    ...(fromEmail ? { fromEmail } : {}),
    ...(deps?.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
  });

  return Response.json(
    {
      ok: true,
      referrerId: result.referrer.id,
      verificationToken,
      company: result.referrer.company,
      companyDomain: result.referrer.companyDomain,
      status: "pending_verification",
      emailSent: emailResult.sent,
      ...(emailResult.provider ? { emailProvider: emailResult.provider } : {}),
      // Only show the one-time code in-page when no email provider is configured yet
      ...(!emailResult.sent ? { verificationCode: result.referrer.verifyCode } : {}),
    },
    { status: 201, headers: { "cache-control": "no-store" } },
  );
}

export const Route = createFileRoute("/api/referrers/")({
  server: {
    handlers: {
      POST: async ({ request }) => handleReferrersPost(request),
    },
  },
});
