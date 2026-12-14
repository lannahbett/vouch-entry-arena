import { createFileRoute } from "@tanstack/react-router";
import { getServerEnv } from "@/lib/server-env";
import { registerReferrer, type RegisterReferrerInput } from "@/lib/vouch-store";

async function trySendVerificationEmail(params: {
  toEmail: string;
  name: string;
  company: string;
  code: string;
  resendApiKey?: string;
  fromEmail?: string;
  fetchImpl?: typeof fetch;
}): Promise<boolean> {
  if (!params.resendApiKey) return false;
  const doFetch = params.fetchImpl ?? fetch;
  try {
    const res = await doFetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: params.fromEmail ?? "Vouch <verify@vouch.app>",
        to: [params.toEmail],
        subject: `Your Vouch verification code: ${params.code}`,
        text: `Hi ${params.name},\n\nEnter this 6-digit code to verify your ${params.company} work email on Vouch:\n\n${params.code}\n\nThis code expires in 15 minutes.`,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function handleReferrersPost(
  request: Request,
  deps?: { resendApiKey?: string; fetchImpl?: typeof fetch; nowMs?: number },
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

  const resendApiKey = deps?.resendApiKey ?? getServerEnv("RESEND_API_KEY");
  const fromEmail = getServerEnv("VOUCH_FROM_EMAIL");
  const emailSent = await trySendVerificationEmail({
    toEmail: result.referrer.email,
    name: result.referrer.name,
    company: result.referrer.company,
    code: result.referrer.verifyCode,
    ...(resendApiKey ? { resendApiKey } : {}),
    ...(fromEmail ? { fromEmail } : {}),
    ...(deps?.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
  });

  return Response.json(
    {
      ok: true,
      referrerId: result.referrer.id,
      company: result.referrer.company,
      companyDomain: result.referrer.companyDomain,
      status: "pending_verification",
      emailSent,
      // When no email provider key is configured yet, return the one-time code so verification can complete in-page
      ...(!emailSent ? { verificationCode: result.referrer.verifyCode } : {}),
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
