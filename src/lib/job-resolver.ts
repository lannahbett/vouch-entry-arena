/**
 * Job URL parser and privacy-safe public metadata resolver for LinkedIn Jobs
 * and company career pages (Computacenter, Greenhouse, Lever, Ashby, Workday, etc.).
 *
 * 100% Web-standards only (Cloudflare Workers + Vite + Vitest compatible).
 */

import { isTestRuntime } from "./persistent-store";

export type ParsedLinkedInJob = {
  isLinkedInJob: boolean;
  jobId?: string;
  canonicalUrl?: string;
  titleGuess?: string;
  companyGuess?: string;
};

export type ResolvedJobMetadata = {
  title?: string;
  company?: string;
  canonicalUrl?: string;
  blocked?: boolean;
  notFound?: boolean;
};

const GENERIC_PATH_SEGMENTS = new Set([
  "jobs",
  "job",
  "view",
  "offer",
  "offers",
  "careers",
  "career",
  "apply",
  "application",
  "position",
  "positions",
  "opening",
  "openings",
  "role",
  "roles",
  "collections",
  "recommended",
  "search",
  "externalapply",
  "comm",
  "en",
  "hu",
  "de",
  "fr",
  "es",
  "uk",
  "us",
  "pk",
  "nl",
  "eu",
  "global",
  "en-us",
  "en-gb",
  "hu-hu",
]);

function capitalizeTitle(raw: string): string {
  const minor = new Set(["of", "in", "for", "and", "to", "the", "a", "an", "on", "with"]);
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, idx) => {
      if (/^[A-Z0-9]{2,5}$/.test(word)) return word;
      const lower = word.toLowerCase();
      if (idx > 0 && minor.has(lower)) return lower;
      return (lower[0] ?? "").toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function isIdOrUuidSegment(seg: string): boolean {
  if (/^\d+$/.test(seg)) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg)) return true;
  if (/^[0-9a-f]{12,}$/i.test(seg)) return true;
  return false;
}

/**
 * Extracts a clean human-readable job title from a URL path slug such as:
 * `/hu/offer/sales-order-management-specialist/1b9bf629-effe-4a4e-a39f-574fa2c7b9f3`
 * -> "Sales Order Management Specialist"
 */
export function extractTitleFromUrlPath(pathname: string): string | undefined {
  const segments = pathname
    .split("/")
    .map((s) => {
      try {
        return decodeURIComponent(s).trim();
      } catch {
        return s.trim();
      }
    })
    .filter(Boolean);

  for (let i = segments.length - 1; i >= 0; i--) {
    const seg = segments[i] ?? "";
    const lower = seg.toLowerCase();
    if (!seg || GENERIC_PATH_SEGMENTS.has(lower) || isIdOrUuidSegment(seg)) continue;
    // Strip trailing numeric job IDs (e.g. "frontend-engineer-4123456789")
    const stripped = seg.replace(/[-_]\d{4,}$/, "").trim();
    if (!stripped || GENERIC_PATH_SEGMENTS.has(stripped.toLowerCase())) continue;
    // Prefer hyphenated/multi-word job title slugs
    if (stripped.includes("-") || stripped.includes("_") || stripped.includes(" ")) {
      const words = stripped.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
      if (words.length >= 4 && words.length <= 80 && /[a-zA-Z]{2}/.test(words)) {
        return capitalizeTitle(words);
      }
    }
  }

  return undefined;
}

/**
 * Parses all common LinkedIn Jobs URL shapes:
 * - https://www.linkedin.com/jobs/view/software-engineer-at-stripe-4123456789/
 * - https://www.linkedin.com/jobs/view/4123456789/
 * - https://www.linkedin.com/jobs/collections/recommended/?currentJobId=4123456789
 * - https://www.linkedin.com/jobs/search/?currentJobId=4123456789
 * - https://hu.linkedin.com/jobs/view/...
 */
export function parseLinkedInJobUrl(parsed: URL): ParsedLinkedInJob {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const isLinkedInHost = host === "linkedin.com" || host.endsWith(".linkedin.com");
  if (!isLinkedInHost) return { isLinkedInJob: false };

  const pathname = parsed.pathname;
  const currentJobId = parsed.searchParams.get("currentJobId")?.trim();
  const isJobsPath = /^\/(?:comm\/)?jobs(?:\/|$)/i.test(pathname);
  if (!isJobsPath && !currentJobId) {
    return { isLinkedInJob: false };
  }

  let jobId: string | undefined;
  let titleGuess: string | undefined;
  let companyGuess: string | undefined;

  // 1. Check ?currentJobId=<digits> (common when copying from LinkedIn search/recommended feed)
  if (currentJobId && /^\d{5,15}$/.test(currentJobId)) {
    jobId = currentJobId;
  }

  // 2. Check /jobs/view/<slug-or-id>
  const viewMatch = pathname.match(/\/jobs\/view\/(?:externalApply\/)?([^/?#]+)/i);
  if (viewMatch?.[1]) {
    let rawSlug = viewMatch[1];
    try {
      rawSlug = decodeURIComponent(rawSlug);
    } catch {
      // Keep raw
    }

    const trailingId = rawSlug.match(/(?:^|-)(\d{5,15})$/);
    if (trailingId?.[1]) {
      jobId = trailingId[1];
    }

    // Parse "<role>-at-<company>-<id>" slug format
    const withoutId = rawSlug.replace(/-\d{5,15}$/, "");
    const atSplit = withoutId.match(/^(.+?)-at-([a-z0-9][a-z0-9-]+)$/i);
    if (atSplit?.[1] && atSplit[2]) {
      titleGuess = capitalizeTitle(atSplit[1].replace(/[-_]+/g, " "));
      companyGuess = capitalizeTitle(atSplit[2].replace(/[-_]+/g, " "));
    } else if (withoutId && !/^\d+$/.test(withoutId) && withoutId.includes("-")) {
      titleGuess = capitalizeTitle(withoutId.replace(/[-_]+/g, " "));
    }
  }

  const canonicalUrl = jobId ? `https://www.linkedin.com/jobs/view/${jobId}/` : parsed.toString();

  return {
    isLinkedInJob: true,
    ...(jobId ? { jobId } : {}),
    canonicalUrl,
    ...(titleGuess ? { titleGuess } : {}),
    ...(companyGuess ? { companyGuess } : {}),
  };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Extracts job title and company name from public HTML `<meta property="og:title">` or `<title>`.
 * Supports LinkedIn ("Eaton hiring Product Manager in Budapest | LinkedIn") and common ATS formats.
 */
export function parseHtmlJobMetadata(html: string, host: string): ResolvedJobMetadata {
  const ogMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']{3,220})["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']{3,220})["'][^>]+property=["']og:title["']/i);
  const titleTagMatch = html.match(/<title[^>]*>([^<]{3,220})<\/title>/i);

  const rawTitle = decodeHtmlEntities(ogMatch?.[1] ?? titleTagMatch?.[1] ?? "");
  if (!rawTitle) return {};

  // Detect LinkedIn login/auth wall titles
  if (
    /^(sign\s+in|log\s+in|linkedin\s+login|join\s+linkedin|security\s+verification|authwall)/i.test(
      rawTitle,
    ) ||
    rawTitle.toLowerCase() === "linkedin"
  ) {
    return { blocked: true };
  }

  const cleanHost = host.toLowerCase().replace(/^www\./, "");
  if (cleanHost === "linkedin.com" || cleanHost.endsWith(".linkedin.com")) {
    const noSuffix = rawTitle.replace(/\s*\|\s*LinkedIn\s*$/i, "").trim();

    // Format 1: "Eaton hiring Sales Order Management Specialist in Budapest, Hungary"
    const hiringMatch = noSuffix.match(/^(.+?)\s+hiring\s+(.+?)(?:\s+in\s+.+)?$/i);
    if (hiringMatch?.[1] && hiringMatch[2]) {
      return {
        company: hiringMatch[1].trim(),
        title: hiringMatch[2].trim(),
      };
    }

    // Format 2: "Product Manager - Eaton" or "Product Manager at Eaton"
    const dashMatch = noSuffix.match(/^(.+?)\s+(?:-|–|—|at)\s+(.+)$/i);
    if (dashMatch?.[1] && dashMatch[2]) {
      return {
        title: dashMatch[1].trim(),
        company: dashMatch[2].trim(),
      };
    }
  }

  // Generic ATS / career page title ("Sales Order Management Specialist | Computacenter" or "Role at Company")
  const atMatch = rawTitle.match(/^(.+?)\s+at\s+([^|\-–—]{2,60})/i);
  if (atMatch?.[1] && atMatch[2]) {
    return {
      title: atMatch[1].trim(),
      company: atMatch[2].trim(),
    };
  }

  const pipeMatch = rawTitle.match(/^([^|\-–—]{3,80})\s*(?:\||-|–|—)\s*([^|\-–—]{2,60})/);
  if (pipeMatch?.[1] && pipeMatch[2]) {
    const left = pipeMatch[1].trim();
    const right = pipeMatch[2].trim();
    if (
      !/^(careers|jobs|apply|greenhouse|lever|ashby|workday|personio|bamboohr|recruitee|smartrecruiters|teamtailor|breezy|icims|jobvite)$/i.test(
        right,
      )
    ) {
      return { title: left, company: right };
    }
    return { title: left };
  }

  return {};
}

const FETCHABLE_JOB_BOARDS = [
  "linkedin.com",
  "boards.greenhouse.io",
  "job-boards.greenhouse.io",
  "jobs.lever.co",
  "jobs.ashbyhq.com",
  "wellfound.com",
  "workable.com",
  "myworkdayjobs.com",
  "personio.de",
  "personio.com",
  "bamboohr.com",
  "smartrecruiters.com",
  "recruitee.com",
  "teamtailor.com",
  "breezy.hr",
  "icims.com",
  "jobvite.com",
];

const GENERIC_ATS_SUBDOMAINS = new Set([
  "www",
  "jobs",
  "job",
  "careers",
  "career",
  "apply",
  "boards",
  "job-boards",
  "wd1",
  "wd2",
  "wd3",
  "wd4",
  "wd5",
]);

/**
 * Extracts a company name from ATS subdomain hosts such as:
 * - `acme-gmbh.jobs.personio.de` -> "Acme Gmbh"
 * - `northwind.bamboohr.com` -> "Northwind"
 * - `eaton.wd1.myworkdayjobs.com` -> "Eaton"
 */
export function deriveCompanyFromAtsHost(host: string): string | undefined {
  const clean = host.toLowerCase().replace(/^www\./, "");
  const patterns = [
    /^([a-z0-9-]+)\.(?:jobs\.)?personio\.(?:de|com)$/,
    /^([a-z0-9-]+)\.bamboohr\.com$/,
    /^([a-z0-9-]+)\.recruitee\.com$/,
    /^([a-z0-9-]+)\.teamtailor\.com$/,
    /^([a-z0-9-]+)\.breezy\.hr$/,
    /^([a-z0-9-]+)\.(?:wd\d+\.)?myworkdayjobs\.com$/,
  ];

  for (const re of patterns) {
    const match = clean.match(re);
    const sub = match?.[1];
    if (sub && !GENERIC_ATS_SUBDOMAINS.has(sub)) {
      return capitalizeTitle(sub.replace(/[-_]+/g, " "));
    }
  }
  return undefined;
}

function isAllowedJobHost(host: string): boolean {
  const clean = host.toLowerCase().replace(/^www\./, "");
  // Reject IP literals, localhost, and private internal hostnames (SSRF defense)
  if (
    !clean ||
    clean === "localhost" ||
    clean.endsWith(".localhost") ||
    clean.endsWith(".local") ||
    clean.endsWith(".internal") ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(clean) ||
    clean.includes(":")
  ) {
    return false;
  }
  const isBoard = FETCHABLE_JOB_BOARDS.some((b) => clean === b || clean.endsWith(`.${b}`));
  const isCareers =
    (clean.startsWith("careers.") || clean.startsWith("jobs.")) && clean.split(".").length >= 3;
  return isBoard || isCareers;
}

/**
 * Fetches public job page metadata (title + company) for supported job hosts only (SSRF-safe).
 * Automatically rewrites LinkedIn `?currentJobId=<id>` links to the public `/jobs/view/<id>/` page
 * and validates any redirect targets against the same job-host allowlist.
 */
export async function resolveJobMetadataFromUrl(
  rawUrl: string,
  deps?: { fetchImpl?: typeof fetch; timeoutMs?: number },
): Promise<ResolvedJobMetadata> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return {};
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return {};
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  // Built-in interactive simulator demo link (never fails on live network fetch; still honors injected test fetchImpl)
  if (
    !deps?.fetchImpl &&
    host === "careers.acme.com" &&
    /^\/jobs\/123\/?$/i.test(parsed.pathname)
  ) {
    return {
      title: "Product Designer",
      company: "Acme",
      canonicalUrl: "https://careers.acme.com/jobs/123",
    };
  }

  if (!isAllowedJobHost(host)) {
    return {};
  }

  const linkedIn = parseLinkedInJobUrl(parsed);
  const atsCompany = deriveCompanyFromAtsHost(host);
  const fallbackCompany = linkedIn.companyGuess ?? atsCompany;
  // If we already parsed both title & company cleanly from the LinkedIn slug, skip the network hop!
  if (linkedIn.isLinkedInJob && linkedIn.titleGuess && linkedIn.companyGuess) {
    return {
      title: linkedIn.titleGuess,
      company: linkedIn.companyGuess,
      ...(linkedIn.canonicalUrl ? { canonicalUrl: linkedIn.canonicalUrl } : {}),
    };
  }

  // Never make outbound HTTP calls during Vitest unless test explicitly injects fetchImpl
  if (isTestRuntime() && !deps?.fetchImpl) {
    return {
      ...(linkedIn.titleGuess ? { title: linkedIn.titleGuess } : {}),
      ...(fallbackCompany ? { company: fallbackCompany } : {}),
      ...(linkedIn.canonicalUrl ? { canonicalUrl: linkedIn.canonicalUrl } : {}),
    };
  }

  let targetUrl = linkedIn.canonicalUrl ?? parsed.toString();
  const doFetch = deps?.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps?.timeoutMs ?? 2500);

  try {
    let res: Response | undefined;
    // Follow at most 2 redirects, validating each redirect target against the allowlist (blocks SSRF redirects)
    for (let hop = 0; hop < 3; hop++) {
      res = await doFetch(targetUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; VouchJobReader/1.0; +https://vouch-entry-arena.lovable.app)",
          Accept: "text/html,application/xhtml+xml",
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) break;
        const nextUrl = new URL(location, targetUrl);
        if (
          (nextUrl.protocol !== "https:" && nextUrl.protocol !== "http:") ||
          !isAllowedJobHost(nextUrl.hostname)
        ) {
          return {
            ...(linkedIn.titleGuess ? { title: linkedIn.titleGuess } : {}),
            ...(fallbackCompany ? { company: fallbackCompany } : {}),
            ...(linkedIn.canonicalUrl ? { canonicalUrl: linkedIn.canonicalUrl } : {}),
            blocked: true,
          };
        }
        targetUrl = nextUrl.toString();
        continue;
      }
      break;
    }

    if (!res || !res.ok) {
      return {
        ...(linkedIn.titleGuess ? { title: linkedIn.titleGuess } : {}),
        ...(fallbackCompany ? { company: fallbackCompany } : {}),
        ...(linkedIn.canonicalUrl ? { canonicalUrl: linkedIn.canonicalUrl } : {}),
        blocked: res ? res.status === 401 || res.status === 403 || res.status === 999 : false,
        notFound: !res || res.status === 404 || res.status === 410 || res.status >= 500,
      };
    }

    const html = (await res.text()).slice(0, 65_536);
    const extracted = parseHtmlJobMetadata(html, host);
    // For ATS subdomains (e.g. <company>.jobs.personio.de), the subdomain IS the company name —
    // never let a city suffix in <title> ("Frontend Engineer - Munich") override it!
    const resolvedCompany = atsCompany ?? extracted.company ?? linkedIn.companyGuess;
    return {
      ...extracted,
      ...(resolvedCompany ? { company: resolvedCompany } : {}),
      ...(linkedIn.canonicalUrl ? { canonicalUrl: linkedIn.canonicalUrl } : {}),
      ...(!extracted.title && linkedIn.titleGuess ? { title: linkedIn.titleGuess } : {}),
    };
  } catch {
    return {
      ...(linkedIn.titleGuess ? { title: linkedIn.titleGuess } : {}),
      ...(fallbackCompany ? { company: fallbackCompany } : {}),
      ...(linkedIn.canonicalUrl ? { canonicalUrl: linkedIn.canonicalUrl } : {}),
      notFound: true,
    };
  } finally {
    clearTimeout(timer);
  }
}
