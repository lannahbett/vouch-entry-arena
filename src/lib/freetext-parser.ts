/**
 * Natural free-text parser and intent classifier for Vouch iMessage & web chat.
 * Deterministic, fast (<1ms), zero external dependencies, Cloudflare Workers compatible.
 */

export type PartialProfile = {
  name?: string;
  school?: string;
  employer?: string;
};

export type SideQuestionKind = "free" | "privacy" | "companies" | "how" | "no_reply" | "no_match";

export type RoleIntent = "seeker" | "referrer" | "recruiter";

/**
 * Detects explicit or conversational role switches:
 * - REFER / "I want to refer" / "I want to vouch" / "I work at ..." -> referrer
 * - SEEK / "I'm looking for a job" -> seeker
 * - HIRE / PILOT / "I want to hire" -> recruiter
 */
export function detectRoleIntent(text: string): RoleIntent | null {
  const clean = text.trim();
  if (!clean) return null;
  const upper = clean.toUpperCase();
  const lower = clean.toLowerCase();

  if (upper === "REFER" || upper === "INDICAR" || upper === "REFERIR") return "referrer";
  if (upper === "SEEK" || upper === "BUSCAR" || upper === "VAGA" || upper === "EMPLEO") {
    return "seeker";
  }
  if (upper === "HIRE" || upper === "PILOT" || upper === "CONTRATAR" || upper === "PILOTO") {
    return "recruiter";
  }

  // Referrer conversational phrases (EN / PT-BR / ES)
  if (
    /\b(want\s+to\s+refer|would\s+like\s+to\s+refer|like\s+to\s+refer|refer\s+people|want\s+to\s+vouch|vouch\s+for\s+people|become\s+a\s+referrer|sign\s+up\s+as\s+a?\s*(referrer|insider)|i'?m\s+an?\s*(referrer|insider)|registered\s+(with\s+my\s+company\s+email|as\s+a?\s*referrer)|switch\s+to\s+referrer|quero\s+indicar|gostaria\s+de\s+indicar|quiero\s+referir|me\s+gustar[ií]a\s+referir)\b/i.test(
      lower,
    ) ||
    (/^i\s+work\s+at\s+/i.test(lower) && !/\b(looking\s+for|apply|job\s+link)\b/i.test(lower))
  ) {
    return "referrer";
  }

  // Recruiter / employer pilot conversational phrases (EN / PT-BR / ES)
  if (
    /\b(want\s+to\s+hire|would\s+like\s+to\s+hire|we\s+are\s+hiring|we'?re\s+hiring|my\s+company\s+is\s+hiring|join\s+the\s+pilot|founding\s+partner\s+pilot|for\s+employers|quero\s+contratar|estamos\s+contratando|quiero\s+contratar)\b/i.test(
      lower,
    )
  ) {
    return "recruiter";
  }

  // Seeker explicit role-switch phrases (EN / PT-BR / ES)
  if (
    /\b(switch\s+to\s+seeker|i'?m\s+looking\s+for\s+a\s+job|looking\s+for\s+a\s+job\s+myself|want\s+to\s+find\s+a\s+job|need\s+a\s+referral\s+myself|estou\s+buscando\s+(emprego|vaga)|procuro\s+(emprego|vaga)|estoy\s+buscando\s+(empleo|trabajo))\b/i.test(
      lower,
    )
  ) {
    return "seeker";
  }

  return null;
}

/**
 * Detects `FEEDBACK` or `FEEDBACK: <text>` / `FEEDBACK <text>` commands.
 * Returns `{ inlineText }` (empty string if user only sent bare `FEEDBACK`), or `null` if not feedback.
 */
export function parseFeedbackCommand(text: string): { inlineText: string } | null {
  const trimmed = text.trim();
  const match = trimmed.match(/^feedback(?:\s*[:\-–—]\s*|\s+(.+)|$)/i);
  if (!match) return null;
  const rest = trimmed.replace(/^feedback\s*[:\-–—]?\s*/i, "").trim();
  return { inlineText: rest };
}

/**
 * Detects `SKILLS: React, TypeScript...` or "my skills are React, Figma..." so seekers can share
 * real skills/tech stack over text for an honest Smarter Fit assessment.
 */
export function parseSkillsCommand(text: string): { skills: string[]; raw: string } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  let body: string | null = null;
  if (/^skills(?:\s*[:\-–—]\s*|\s+)/i.test(trimmed)) {
    body = trimmed.replace(/^skills\s*[:\-–—]?\s*/i, "").trim();
  } else if (/^my\s+skills\s+(?:are|include)\s*[:\-–—]?\s*/i.test(trimmed)) {
    body = trimmed.replace(/^my\s+skills\s+(?:are|include)\s*[:\-–—]?\s*/i, "").trim();
  }
  if (body === null) return null;

  const skills = body
    .split(/[,;|/\n]+|\band\b/i)
    .map((s) => s.replace(/[.!?]+$/, "").trim())
    .filter((s) => s.length >= 2 && s.length <= 50)
    .slice(0, 15);

  return { skills, raw: body };
}

/** Detects explicit PRO command or natural request to unlock the $5 Vouch Pro Fit Pack. */
export function isProCommand(text: string): boolean {
  const clean = text.trim().toLowerCase();
  if (!clean) return false;
  if (clean === "pro" || clean === "pro fit" || clean === "pro pack") return true;
  return /\b(buy\s+pro|unlock\s+pro|upgrade\s+to\s+pro|vouch\s+pro\s+fit\s+pack|pro\s+fit\s+pack)\b/i.test(
    clean,
  );
}

/** Extracts the first http(s) URL anywhere inside a free-text message. */
export function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s<>]+/i);
  if (!match?.[0]) return null;
  return match[0].replace(/[.,!?;:)\]]+$/, "");
}

/** True when a user opens with a greeting or asks for a referral without typing exact START. */
export function isGreetingOrStart(text: string): boolean {
  const clean = text.trim().toLowerCase();
  if (!clean) return false;
  if (
    /^(start|begin|restart|hi+|hey+|hello+|hola|yo|sup|salam|assalam\w*|good\s+(morning|afternoon|evening))[\s!.,?]*$/i.test(
      clean,
    )
  ) {
    return true;
  }
  if (/\b(need|want|looking\s+for|help\s+me\s+get)\b.*\breferral\b/i.test(clean)) {
    return true;
  }
  if (/^(hi|hey|hello)\b/i.test(clean) && clean.length <= 60) {
    return true;
  }
  return false;
}

/**
 * Detects conversational side questions that should be answered WITHOUT losing the user's current stage.
 */
export function detectSideQuestion(text: string): SideQuestionKind | null {
  const clean = text.trim().toLowerCase();
  if (!clean) return null;

  // Pricing / free check (EN / PT-BR / ES)
  if (
    /\b(is\s+(this|it|vouch)\s+free|do\s+i\s+(have\s+to\s+)?pay|how\s+much\s+does\s+(this|it|vouch)\s+cost|any\s+cost|does\s+it\s+cost|pricing|cost\s+anything|[eé]\s+gr[aá]tis|custa\s+algo|es\s+gratis|cu[aá]nto\s+cuesta)\b/i.test(
      clean,
    )
  ) {
    return "free";
  }

  // Privacy check (EN / PT-BR / ES)
  if (
    /\b(is\s+my\s+(cv|resume|info|data|number|name)\s+(private|safe|hidden)|will\s+they\s+see\s+my\s+(name|cv|resume|number|contact)|privacy|anonymous|privacidade|privacidad|an[oôó]nimo)\b/i.test(
      clean,
    )
  ) {
    return "privacy";
  }

  // What if no insider replies / timeout / reminder? (EN / PT-BR / ES)
  if (
    /\b(no\s+(one|body|insider|referrer)\s+(replies|responds|answers)|if\s+(they|someone|the\s+insider)\s+(don'?t|doesn'?t)\s+(reply|respond|answer)|what\s+if\s+no\s+reply|no\s+response|timeout|how\s+long\s+(does\s+it\s+take|until\s+they\s+reply)|se\s+ningu[eé]m\s+responder|si\s+nadie\s+responde)\b/i.test(
      clean,
    )
  ) {
    return "no_reply";
  }

  // What if there is no match / no insider for my company? (EN / PT-BR / ES)
  if (
    /\b(no\s+match(\s+for\s+my\s+company)?|if\s+there('?s|\s+is)\s+no\s+(match|insider|referrer)|company\s+(isn'?t|is\s+not)\s+(listed|there|on\s+vouch)|no\s+insider\s+(at|for)\s+my\s+company|sem\s+colaborador|n[aã]o\s+tiver\s+ningu[eé]m|no\s+hay\s+coincidencia|no\s+hay\s+empleado)\b/i.test(
      clean,
    )
  ) {
    return "no_match";
  }

  // Connector companies list (EN / PT-BR / ES)
  if (
    /\b(which\s+companies|what\s+companies|list\s+of\s+companies|connector\s+companies|where\s+do\s+you\s+have\s+(referrers|connectors|insiders)|who\s+can\s+refer|quais\s+empresas|qu[eé]\s+empresas)\b/i.test(
      clean,
    )
  ) {
    return "companies";
  }

  // General help / how it works (EN / PT-BR / ES)
  if (
    /^(help|\?|ajuda|ayuda|how\s+does\s+(this|it|vouch)\s+work\??|what\s+do\s+i\s+do\??|como\s+funciona\??|c[oó]mo\s+funciona\??)$/i.test(
      clean,
    )
  ) {
    return "how";
  }

  return null;
}

/** Detects natural seeker replies for ASK or TIPS while in awaiting_ask (EN / PT-BR / ES). */
export function detectSeekerActionIntent(text: string): "ASK" | "TIPS" | null {
  const clean = text.trim().toLowerCase();
  if (!clean) return null;

  // TIPS intent
  if (
    /^(tips?|advice|feedback|dicas?|consejos?)[\s!.,?]*$/i.test(clean) ||
    /\b(how\s+(do|can)\s+i\s+improve|improve\s+my\s+(fit|cv|resume|chances)|cv\s+tips?|resume\s+tips?|fit\s+report|what\s+should\s+i\s+(fix|improve)|show\s+tips?|como\s+melhorar|c[oó]mo\s+mejorar)\b/i.test(
      clean,
    )
  ) {
    return "TIPS";
  }

  // ASK intent
  if (
    /^(ask|yes|yep|yeah|yup|sure|ok|okay|go\s+ahead|please\s+do|do\s+it|send\s+it|sounds\s+good|let'?s\s+do\s+it|yes\s+please|pedir|sim|s[ií]|pode\s+enviar|enviar|por\s+favor)[\s!.,?]*$/i.test(
      clean,
    ) ||
    /\b(go\s+ahead|send\s+(the\s+)?(request|referral)|request\s+(a\s+)?referral|ask\s+(them|for\s+a\s+referral)|please\s+(ask|send|refer)|refer\s+me|pedir\s+indica[cç][aã]o|pedir\s+referencia)\b/i.test(
      clean,
    )
  ) {
    return "ASK";
  }

  return null;
}

/** Detects natural referrer replies for YES / FLAG / NO (EN / PT-BR / ES). */
export function detectReferrerDecisionIntent(text: string): "YES" | "FLAG" | "NO" | null {
  const clean = text.trim().toLowerCase();
  if (!clean) return null;

  if (
    /^(flag|sinalizar)[\s!.,]*$/i.test(clean) ||
    /\b(flag|pass\s+(to|it\s+to)\s+(my\s+)?recruiter|forward\s+to\s+(my\s+)?recruiter|send\s+to\s+(my\s+)?recruiter|enviar\s+(ao|para)\s+rh)\b/i.test(
      clean,
    )
  ) {
    return "FLAG";
  }

  if (
    /^(yes|yep|yeah|yup|sure|sim|s[ií]|happy\s+to\s+refer|i\s+can\s+refer|i'?ll\s+refer(\s+them)?|count\s+me\s+in|yes\s+please|posso\s+indicar|puedo\s+referir)[\s!.,]*$/i.test(
      clean,
    ) ||
    /\b(happy\s+to\s+refer|i\s+can\s+refer|i'?ll\s+refer|agree\s+to\s+refer|posso\s+indicar|puedo\s+referir)\b/i.test(
      clean,
    )
  ) {
    return "YES";
  }

  if (
    /^(no|nope|n[aã]o|decline|pass|not\s+now|not\s+right\s+now|can'?t\s+help|sorry\s+can'?t|agora\s+n[aã]o|ahora\s+no)[\s!.,]*$/i.test(
      clean,
    ) ||
    /\b(can'?t\s+refer|cannot\s+refer|can'?t\s+help|decline\s+this|n[aã]o\s+posso\s+indicar|no\s+puedo\s+referir)\b/i.test(
      clean,
    )
  ) {
    return "NO";
  }

  return null;
}

function cleanFieldValue(raw: string): string {
  return raw
    .replace(
      /^(my\s+name\s+is|i'?m|i\s+am|name\s*:|school\s*:|university\s*:|employer\s*:|company\s*:)\s*/i,
      "",
    )
    .replace(/[.!?]+$/, "")
    .trim();
}

function isStudentOrNoneEmployer(text: string): boolean {
  return /^(student|recent\s+grad(uate)?|fresh\s+grad(uate)?|none|n\/a|unemployed|no\s+employer|still\s+studying)$/i.test(
    text.trim(),
  );
}

/**
 * Extracts name, school, and most recent employer from:
 * - Comma-separated: "Sara, LUMS, Careem"
 * - Labelled: "Name: Sara | School: LUMS | Employer: Careem"
 * - Natural sentences: "Hi I'm Ali, I studied at LUMS and currently work at Careem"
 * - Multi-message incremental replies: "Ali" -> "LUMS" -> "Careem" (or "student")
 */
export function extractOnboardingFields(
  text: string,
  existing: PartialProfile = {},
): PartialProfile {
  const result: PartialProfile = { ...existing };
  const trimmed = text.trim();
  if (!trimmed || extractFirstUrl(trimmed)) return result;

  // 1. Classic 3-part comma or pipe format ("Sara, LUMS, Careem" or "Name: Sara | School: LUMS | Employer: Careem")
  const delimited = trimmed
    .split(/[,|;\n]+/)
    .map((p) => cleanFieldValue(p))
    .filter(Boolean);

  if (
    delimited.length >= 3 &&
    !/\b(studied|graduated|worked|working|work\s+at|from|went\s+to)\b/i.test(trimmed)
  ) {
    if (delimited[0]) result.name = delimited[0];
    if (delimited[1]) result.school = delimited[1];
    if (delimited[2]) result.employer = delimited[2];
    return result;
  }

  // 2. Explicit natural sentence patterns
  const nameMatch = trimmed.match(
    /(?:my\s+name\s+is|i'?m|i\s+am|name\s*:)\s+([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)?)/i,
  );
  if (nameMatch?.[1]) {
    const candidate = nameMatch[1]
      .replace(/\s+(from|at|studied|graduated|working|worked|currently|and)$/i, "")
      .trim();
    if (candidate.length >= 2 && !/^(a|an|the|looking|here|interested|student)$/i.test(candidate)) {
      result.name = candidate;
    }
  }

  const schoolMatch = trimmed.match(
    /(?:studied\s+at|graduated\s+from|went\s+to|alumni\s+of|school\s*:|university\s*:|degree\s+from|from)\s+([A-Za-z0-9][A-Za-z0-9 &.'-]{1,45}?)(?=\s*(?:,|and\b|currently\b|working\b|worked\b|work\s+at\b|ex-|at\b|\.|$))/i,
  );
  if (schoolMatch?.[1]) {
    const schoolVal = cleanFieldValue(schoolMatch[1]);
    if (schoolVal.length >= 2) {
      result.school = schoolVal;
    }
  }

  const employerMatch = trimmed.match(
    /(?:worked\s+at|working\s+at|currently\s+at|work\s+at|employer\s*:|company\s*:|ex-)\s*([A-Za-z0-9][A-Za-z0-9 &.'-]{1,45}?)(?=\s*(?:,|and\b|\.|$))/i,
  );
  if (employerMatch?.[1]) {
    const empVal = cleanFieldValue(employerMatch[1]);
    if (empVal.length >= 2) {
      result.employer = empVal;
    }
  }

  // Handle "student" / "fresh grad" mentioned in a sentence when employer is still missing
  if (
    !result.employer &&
    /\b(student|fresh\s+grad|recent\s+grad|no\s+prior\s+employer)\b/i.test(trimmed)
  ) {
    result.employer = "Recent graduate";
  }

  // If sentence patterns already found at least one new field, check if 2 comma parts filled school+employer
  const foundSomething =
    result.name !== existing.name ||
    result.school !== existing.school ||
    result.employer !== existing.employer;

  if (foundSomething) {
    return result;
  }

  // 3. Multi-message incremental slot filling (when user sends 1 or 2 short fields at a time)
  if (delimited.length === 2) {
    if (!result.name && !result.school) {
      result.name = delimited[0]!;
      result.school = delimited[1]!;
      return result;
    }
    if (result.name && !result.school && !result.employer) {
      result.school = delimited[0]!;
      result.employer = isStudentOrNoneEmployer(delimited[1]!) ? "Recent graduate" : delimited[1]!;
      return result;
    }
  }

  if (delimited.length === 1 && trimmed.length <= 60) {
    const val = delimited[0]!;
    if (!result.name) {
      // Avoid treating a random sentence or question as a name
      const wordCount = val.split(/\s+/).length;
      if (wordCount <= 3 && !val.includes("?")) {
        result.name = val;
      }
      return result;
    }
    if (!result.school) {
      if (!val.includes("?")) {
        result.school = val;
      }
      return result;
    }
    if (!result.employer) {
      result.employer = isStudentOrNoneEmployer(val) ? "Recent graduate" : val;
      return result;
    }
  }

  return result;
}
