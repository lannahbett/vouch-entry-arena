/**
 * Full EN / PT-BR / ES message templates for Vouch's iMessage / SMS / /try bot.
 * English strings stay 100% verbatim to preserve full backward compatibility.
 */

import type { PartialProfile, SideQuestionKind } from "./freetext-parser";

export type BotLocale = "en" | "pt-BR" | "es";

export function botEmptyPrompt(locale: BotLocale): string {
  if (locale === "pt-BR") return "Envie uma mensagem ou digite START (ou Olá) para começar.";
  if (locale === "es") return "Envía un mensaje o escribe START (o Hola) para empezar.";
  return "Please send a message or text START to begin.";
}

export function botIdleFallback(locale: BotLocale): string {
  if (locale === "pt-BR") {
    return "Olá! Envie START (ou Olá para buscar vaga, REFER para indicar pessoas, HIRE para o piloto de empresas) para começar. 🙂";
  }
  if (locale === "es") {
    return "¡Hola! Envía START (o Hola para buscar empleo, REFER para referir personas, HIRE para el piloto de empresas) para empezar. 🙂";
  }
  return "Hi! Text START (or SEEK for a job, REFER to help others, HIRE for the employer pilot) to begin. 🙂";
}

export function botMissingOnboarding(locale: BotLocale, partial: PartialProfile): string {
  if (locale === "pt-BR") {
    if (partial.name && partial.school && !partial.employer) {
      return `Anotado — ${partial.name}, de ${partial.school}. Qual foi sua empresa mais recente? (Responda "estudante" se ainda não trabalhou.)`;
    }
    if (partial.name && !partial.school && partial.employer) {
      return `Obrigado, ${partial.name} (${partial.employer}). Onde você estudou por último?`;
    }
    if (!partial.name && partial.school && partial.employer) {
      return `Anotado: ${partial.school} e ${partial.employer}! Qual é o seu nome?`;
    }
    if (partial.name && !partial.school && !partial.employer) {
      return `Prazer, ${partial.name}! Onde você estudou por último e qual foi sua empresa mais recente?`;
    }
    if (!partial.name && partial.school && !partial.employer) {
      return `Anotado: ${partial.school}! Qual é o seu nome e sua empresa mais recente?`;
    }
    if (!partial.name && !partial.school && partial.employer) {
      return `Anotado: ${partial.employer}! Qual é o seu nome e onde você estudou por último?`;
    }
    return "Me diga seu nome, a última faculdade onde estudou e sua empresa mais recente — em uma linha ou mensagens separadas (ex.: Sara, USP, Nubank).";
  }

  if (locale === "es") {
    if (partial.name && partial.school && !partial.employer) {
      return `Perfecto — ${partial.name}, de ${partial.school}. ¿Cuál fue tu empresa más reciente? (Responde "estudiante" si eres recién graduado.)`;
    }
    if (partial.name && !partial.school && partial.employer) {
      return `Gracias, ${partial.name} (${partial.employer}). ¿Dónde estudiaste por última vez?`;
    }
    if (!partial.name && partial.school && partial.employer) {
      return `Anotado: ${partial.school} y ${partial.employer}. ¿Cuál es tu nombre?`;
    }
    if (partial.name && !partial.school && !partial.employer) {
      return `¡Mucho gusto, ${partial.name}! ¿Dónde estudiaste por última vez y cuál fue tu empresa más reciente?`;
    }
    if (!partial.name && partial.school && !partial.employer) {
      return `¡Anotado ${partial.school}! ¿Cuál es tu nombre y tu empresa más reciente?`;
    }
    if (!partial.name && !partial.school && partial.employer) {
      return `¡Anotado ${partial.employer}! ¿Cuál es tu nombre y dónde estudiaste por última vez?`;
    }
    return "Dime tu nombre, la última universidad donde estudiaste y tu empresa más reciente — en una línea o mensajes separados (ej.: Sara, UNAM, Mercado Libre).";
  }

  if (partial.name && partial.school && !partial.employer) {
    return `Got it — ${partial.name} from ${partial.school}. What's your most recent employer? (Reply "student" if you're a recent grad.)`;
  }
  if (partial.name && !partial.school && partial.employer) {
    return `Thanks, ${partial.name} (${partial.employer}). Where did you last study?`;
  }
  if (!partial.name && partial.school && partial.employer) {
    return `Got ${partial.school} and ${partial.employer}! What's your name?`;
  }
  if (partial.name && !partial.school && !partial.employer) {
    return `Nice to meet you, ${partial.name}! Where did you last study, and what's your most recent employer?`;
  }
  if (!partial.name && partial.school && !partial.employer) {
    return `Got ${partial.school}! What's your name and most recent employer?`;
  }
  if (!partial.name && !partial.school && partial.employer) {
    return `Got ${partial.employer}! What's your name and where did you last study?`;
  }
  return "Tell me your name, the last place you studied, and your most recent employer — in one line or separate texts (for example: Sara, LUMS, Careem).";
}

export function botSideQuestion(
  locale: BotLocale,
  kind: SideQuestionKind,
  stage: string,
  companyNames: string[],
  publicOrigin: string,
): string {
  if (locale === "pt-BR") {
    const hint =
      stage === "onboarding"
        ? "Quando quiser, envie seu nome, última faculdade e última empresa."
        : stage === "awaiting_job" || stage === "awaiting_paste"
          ? "Envie o link da vaga (ou cole o cargo e a empresa) quando quiser."
          : stage === "awaiting_ask"
            ? "Responda ASK (ou PEDIR) para enviar o pedido de indicação, ou TIPS (DICAS) para melhorar seu CV."
            : stage === "sent"
              ? "Seu pedido de indicação está ativo — aviso por mensagem assim que responderem."
              : "Envie Olá ou START (ou cole o link de uma vaga) quando quiser começar.";
    if (kind === "free") {
      return `Sim — indicações na Vouch são sempre 100% grátis para candidatos, e nunca pagamos quem indica. As empresas financiam a plataforma.\n\n${hint}`;
    }
    if (kind === "privacy") {
      return `Seu nome, telefone e CV ficam totalmente privados até que um colaborador verificado responda YES.\n\n${hint}`;
    }
    if (kind === "companies") {
      return `Empresas ativas agora: ${companyNames.join(", ")}. Veja a lista completa em ${publicOrigin}/companies.\n\n${hint}`;
    }
    if (kind === "no_reply") {
      return `Se um colaborador não responder em até 48 horas, a Vouch envia um lembrete gentil e verifica se há outro colaborador verificado na empresa — além de liberar seu Cartão de Fit anônimo para enviar direto ao time de Talent Sourcing. Você nunca fica no escuro.\n\n${hint}`;
    }
    if (kind === "no_match") {
      return `Se ainda não houver colaborador verificado na empresa com vínculo em comum, a Vouch ainda gera seu Relatório de Fit por IA + Cartão Compartilhável anônimo, coloca você na fila de espera da empresa (avisamos assim que alguém entrar) e mostra empresas ativas em ${publicOrigin}/companies.\n\n${hint}`;
    }
    return `Envie seu nome, última faculdade e última empresa, e depois o link da vaga. Eu avalio seu fit e encontro um colaborador verificado com vínculo em comum.\n\n${hint}`;
  }

  if (locale === "es") {
    const hint =
      stage === "onboarding"
        ? "Cuando gustes, envía tu nombre, última universidad y última empresa."
        : stage === "awaiting_job" || stage === "awaiting_paste"
          ? "Envía el enlace de la vacante (o pega el puesto y la empresa) cuando quieras."
          : stage === "awaiting_ask"
            ? "Responde ASK (o PEDIR) para enviar la solicitud de referencia, o TIPS (CONSEJOS) para mejorar tu CV."
            : stage === "sent"
              ? "Tu solicitud sigue activa — te avisaré por mensaje apenas respondan."
              : "Envía Hola o START (o pega un enlace de vacante) cuando quieras empezar.";
    if (kind === "free") {
      return `Sí — las referencias en Vouch son siempre 100% gratis para candidatos, y nunca pagamos a referentes. Las empresas financian la plataforma.\n\n${hint}`;
    }
    if (kind === "privacy") {
      return `Tu nombre, teléfono y CV permanecen completamente privados hasta que un empleado verificado responda YES.\n\n${hint}`;
    }
    if (kind === "companies") {
      return `Empresas activas ahora: ${companyNames.join(", ")}. Mira la lista completa en ${publicOrigin}/companies.\n\n${hint}`;
    }
    if (kind === "no_reply") {
      return `Si un empleado no responde en 48 horas, Vouch le envía un recordatorio amable y busca otro referente verificado en la empresa — además puedes usar tu Tarjeta de Ajuste anónima con Talent Sourcing. Nunca te quedas sin respuesta.\n\n${hint}`;
    }
    if (kind === "no_match") {
      return `Si aún no hay un empleado verificado en esa empresa con perfil afín, Vouch igual genera tu Reporte de Ajuste con IA + Tarjeta Compartible anónima, te añade a la lista de espera de esa empresa (te avisamos apenas se una alguien) y muestra empresas activas en ${publicOrigin}/companies.\n\n${hint}`;
    }
    return `Envíame tu nombre, última universidad y última empresa, y luego el enlace de la vacante. Evalúo tu ajuste y busco a un empleado verificado con algo en común.\n\n${hint}`;
  }

  const stageHint =
    stage === "onboarding"
      ? "Whenever you're ready, share your name, last school, and most recent employer."
      : stage === "awaiting_job" || stage === "awaiting_paste"
        ? "Send a job link (or paste the role and company) whenever you're ready."
        : stage === "awaiting_ask"
          ? "Reply ASK (or 'go ahead') to send the referral request, or TIPS for fit advice."
          : stage === "sent"
            ? "Your referral request is still active — I'll text you as soon as your connection replies."
            : "Send Hi or START (or paste a job link) whenever you'd like to begin.";

  if (kind === "free") {
    return `Yes — referrals on Vouch are always 100% free for job seekers, and we never pay referrers. Companies pay for the platform.\n\n${stageHint}`;
  }
  if (kind === "privacy") {
    return `Your name, phone number, and CV stay completely private until a verified employee replies YES.\n\n${stageHint}`;
  }
  if (kind === "companies") {
    return `Current connector companies: ${companyNames.join(", ")}. See the full list at ${publicOrigin}/companies.\n\n${stageHint}`;
  }
  if (kind === "no_reply") {
    return `If an insider doesn't reply within 48 hours, Vouch automatically sends a gentle follow-up reminder and checks for another verified insider at the company — and you also get a Shareable Anonymized Fit Card to reach Talent Sourcing directly. You're never left hanging.\n\n${stageHint}`;
  }
  if (kind === "no_match") {
    return `If no verified insider at your company matches your background yet, Vouch still runs your full AI CV Fit Report & Shareable Anonymized Fit Card, places you in that company's waiting queue (so we text you as soon as an insider joins), and shows active companies at ${publicOrigin}/companies.\n\n${stageHint}`;
  }
  return `Text me your name, last school, and most recent employer, then send a job link. I check your fit and match you with a verified employee who shares your background.\n\n${stageHint}`;
}

export function botNeedJobBeforeAction(locale: BotLocale): string {
  if (locale === "pt-BR") {
    return "Envie primeiro o link da vaga (ou cole o cargo e a empresa, ex.: Product Designer na Acme) — depois responda ASK para pedir indicação ou TIPS para ver seu Relatório de Fit.";
  }
  if (locale === "es") {
    return "Envía primero el enlace de la vacante (o pega el puesto y la empresa, ej.: Product Designer en Acme) — luego responde ASK para pedir referencia o TIPS para ver tu Reporte de Ajuste.";
  }
  return "Send a job link (or paste a role and company, e.g. Product Designer at Acme) first — then reply ASK to request a referral or TIPS for your Fit Report.";
}

export function botJobFitLine(locale: BotLocale, score: number | null): string {
  if (locale === "pt-BR") {
    return score !== null
      ? `Sua aderência (fit): ${score}% (com base no seu CV/habilidades)`
      : `Análise inicial — anexe seu CV (PDF) aqui, envie em /try ou /profile, ou digite "SKILLS: ..." para uma avaliação real de IA.`;
  }
  if (locale === "es") {
    return score !== null
      ? `Tu ajuste (fit): ${score}% (según tu CV/habilidades guardadas)`
      : `Revisión inicial — adjunta tu CV (PDF) aquí, súbelo en /try o /profile, o escribe "SKILLS: ..." para una evaluación real con IA.`;
  }
  return score !== null
    ? `Your fit score: ${score}% (based on your saved CV/skills)`
    : `Initial match check — attach your CV (PDF) here, upload at /try or /profile, or text "SKILLS: ..." for a real AI CV review & fit score.`;
}

export function botJobMatchedReplies(params: {
  locale: BotLocale;
  title: string;
  company: string;
  fitSummaryLine: string;
  strengths: string[];
  gaps: string[];
  matchedBy: "school" | "employer";
  matchedValue: string;
}): string[] {
  const { locale, title, company, fitSummaryLine, strengths, gaps, matchedBy, matchedValue } =
    params;

  if (locale === "pt-BR") {
    const reason =
      matchedBy === "school"
        ? `também estudou em ${matchedValue}`
        : `também trabalhou em ${matchedValue}`;
    return [
      `${title} na ${company}.\n\n${fitSummaryLine}\n\nPontos fortes:\n• ${strengths[0]}\n• ${strengths[1]}\n\nPontos a melhorar:\n• ${gaps[0]}`,
      `Ótima notícia! Encontramos um colaborador verificado da ${company} que ${reason}.\n\nResponda ASK (ou PEDIR) para enviar um pedido anônimo de indicação (seus dados ficam ocultos até ele responder YES), ou anexe seu CV em PDF / responda TIPS (DICAS) para uma revisão completa primeiro.`,
    ];
  }

  if (locale === "es") {
    const reason =
      matchedBy === "school"
        ? `también estudió en ${matchedValue}`
        : `también trabajó en ${matchedValue}`;
    return [
      `${title} en ${company}.\n\n${fitSummaryLine}\n\nPuntos fuertes:\n• ${strengths[0]}\n• ${strengths[1]}\n\nÁreas de mejora:\n• ${gaps[0]}`,
      `¡Excelente noticia! Encontramos un empleado verificado en ${company} que ${reason}.\n\nResponde ASK (o PEDIR) para enviarle una solicitud anónima de referencia (tus datos siguen privados hasta que responda YES), o adjunta tu CV en PDF / responde TIPS (CONSEJOS) primero.`,
    ];
  }

  const matchReason =
    matchedBy === "school" ? `also studied at ${matchedValue}` : `also worked at ${matchedValue}`;
  return [
    `${title} at ${company}.\n\n${fitSummaryLine}\n\nStrong matches:\n• ${strengths[0]}\n• ${strengths[1]}\n\nAreas to improve:\n• ${gaps[0]}`,
    `Good news! We found a verified ${company} employee who ${matchReason}.\n\nReply ASK (or "go ahead") to send them an anonymous referral request (your contact details stay hidden until they say YES), or attach your PDF CV / reply TIPS for a full CV review first.`,
  ];
}

export function botJobNoInsiderReply(params: {
  locale: BotLocale;
  title: string;
  company: string;
  fitSummaryLine: string;
}): string {
  const { locale, title, company, fitSummaryLine } = params;
  if (locale === "pt-BR") {
    return `${title} na ${company}.\n\n${fitSummaryLine}\n\nComo funciona o pareamento: a Vouch conecta você com colaboradores verificados da sua faculdade ou ex-empresa. Ainda não há colaborador verificado da ${company} com vínculo em comum — responda TIPS (DICAS) ou anexe seu CV em PDF para revisão personalizada, e vamos te avisar se alguém da ${company} entrar! Veja empresas ativas em /companies.`;
  }
  if (locale === "es") {
    return `${title} en ${company}.\n\n${fitSummaryLine}\n\nCómo funciona la conexión: Vouch te conecta con empleados verificados de tu universidad o antigua empresa. Aún no hay un empleado verificado de ${company} con perfil afín — responde TIPS (CONSEJOS) o adjunta tu CV en PDF para tu revisión personalizada, y te avisaremos si alguien de ${company} se une. Mira empresas activas en /companies.`;
  }
  return `${title} at ${company}.\n\n${fitSummaryLine}\n\nHow matching works: Vouch connects you with verified insiders who share your school or a past employer. No verified insider at ${company} matches your background yet — reply TIPS (or attach your PDF CV) for your personal CV review & rewrite, we'll text you if an insider joins, or browse active companies at /companies.`;
}

export function botInvalidJobPrompt(locale: BotLocale): string {
  if (locale === "pt-BR") {
    return "Isso não parece um link de vaga. Envie um link começando com https://, ou cole o cargo e a empresa (ex.: Product Designer na Acme — Figma, UX research).";
  }
  if (locale === "es") {
    return "Eso no parece un enlace de vacante. Envía un enlace que empiece con https://, o pega el puesto y la empresa (ej.: Product Designer en Acme — Figma, UX research).";
  }
  return "That doesn't look like a job link. Send a link starting with https://, or paste the role and company (for example: Product Designer at Acme — Figma, UX research).";
}

export function botAskSentReply(locale: BotLocale, isRealOrLinq: boolean): string {
  if (locale === "pt-BR") {
    const simSuffix = isRealOrLinq
      ? ""
      : " (Nesta simulação, você também pode testar o lado do colaborador respondendo YES, FLAG ou NO.)";
    return `Pronto! ✅ Seu pedido de indicação foi enviado.\n\nSeus dados de contato e CV continuam privados até o colaborador aceitar.\n\nVou avisar você assim que houver resposta.${simSuffix}`;
  }
  if (locale === "es") {
    const simSuffix = isRealOrLinq
      ? ""
      : " (En esta simulación, también puedes probar el lado del empleado respondiendo YES, FLAG o NO.)";
    return `¡Listo! ✅ Tu solicitud de referencia fue enviada.\n\nTus datos de contacto y CV siguen privados hasta que el empleado acepte.\n\nTe avisaré apenas responda.${simSuffix}`;
  }
  const simSuffix = isRealOrLinq
    ? ""
    : " (In this simulation, you can also test the referrer's side by replying YES, FLAG, or NO.)";
  return `Done! ✅ Your referral request has been sent.\n\nYour contact details and CV remain private until the employee agrees.\n\nI'll notify you when they respond.${simSuffix}`;
}

export function botAskReminderReply(locale: BotLocale): string {
  if (locale === "pt-BR") {
    return "Responda ASK (ou PEDIR) para solicitar a indicação, ou TIPS (DICAS) para melhorar seu CV primeiro.";
  }
  if (locale === "es") {
    return "Responde ASK (o PEDIR) para solicitar la referencia, o TIPS (CONSEJOS) para mejorar tu ajuste primero.";
  }
  return 'Reply ASK (or "go ahead") to request the referral, or TIPS to improve your fit first.';
}

export function botNoPendingReferrerReply(locale: BotLocale): string {
  if (locale === "pt-BR") {
    return "Ainda não há nenhum pedido de candidato aguardando sua resposta — YES, FLAG e NO servem para responder quando a Vouch enviar um cartão de candidato.\n\n• Responda QUEUE (FILA) para ver candidatos esperando na sua empresa\n• Responda DEMO para praticar com um cartão de exemplo agora\n• Responda SEEK se você estiver buscando uma vaga";
  }
  if (locale === "es") {
    return "Aún no hay ninguna solicitud de candidato esperando tu respuesta — YES, FLAG y NO responden a una tarjeta de candidato cuando Vouch te la envía.\n\n• Responde QUEUE (COLA) para ver candidatos esperando en tu empresa\n• Responde DEMO para practicar con una tarjeta de ejemplo ahora\n• Responde SEEK si estás buscando empleo";
  }
  return "There is no active candidate request waiting for your reply yet — YES, FLAG, and NO answer a candidate card after Vouch sends one.\n\n• Reply QUEUE to check waiting candidates at your company\n• Reply DEMO to practice with a sample candidate card right now\n• Reply SEEK if you're looking for a job yourself";
}

export function botReferrerSignupPitch(locale: BotLocale, publicOrigin: string): string {
  if (locale === "pt-BR") {
    return `Incrível — fique com 100% do bônus oficial de indicação da sua empresa ($1k–$5k+) nos seus termos! Cadastre-se uma vez em ${publicOrigin}/refer com seu e-mail corporativo (apagado logo após 1 código) ou LinkedIn.\n\nComo funciona: a Vouch envia mensagens automaticamente quando um candidato compatível aplicar na sua empresa — basta responder YES (indicar no portal interno), FLAG (encaminhar anônimo para Talent Sourcing) ou NO.\n\nResponda DEMO para testar um cartão de exemplo agora, ou SEEK para buscar emprego. (É de Talent Sourcing ou RH? Envie HIRE ou acesse ${publicOrigin}/employers.)`;
  }
  if (locale === "es") {
    return `¡Genial — quédate con el 100% del bono oficial de referidos de tu empresa ($1k–$5k+) en tus términos! Regístrate una vez en ${publicOrigin}/refer con tu correo laboral (borrado tras 1 código) o LinkedIn.\n\nCómo funciona: Vouch te escribe automáticamente cuando un candidato afín aplica a tu empresa — solo respondes YES (referir en tu portal interno), FLAG (pasar anónimo a Talent Sourcing) o NO.\n\nResponde DEMO para probar una tarjeta de ejemplo ahora, o SEEK para buscar empleo. (¿Eres de Talent Sourcing o RR. HH.? Envía HIRE o visita ${publicOrigin}/employers.)`;
  }
  return `Awesome — keep 100% of your company's official referral bonus ($1k–$5k+) on your terms! Sign up once at ${publicOrigin}/refer with your work email (permanently deleted after 1 code) or LinkedIn.\n\nHow it works: Vouch automatically texts you when a vetted candidate matches your company — you don't need to search. Just reply YES (submit via your company portal), FLAG (pass anonymously to Talent Sourcing), or NO.\n\nReply DEMO to preview a sample candidate card right now, or SEEK to look for a job yourself. (In-house Talent Sourcer or HR? Text HIRE or visit ${publicOrigin}/employers.)`;
}

export function botSeekerSwitchReply(
  locale: BotLocale,
  profile?: { name: string; school: string; employer: string },
): string {
  if (locale === "pt-BR") {
    if (profile) {
      return `Modo candidato ativado, ${profile.name}! Seu perfil (${profile.school}, ${profile.employer}) continua salvo. Envie o link da vaga quando quiser.`;
    }
    return "Modo candidato ativado! Primeiro, qual é o seu nome, a última faculdade onde estudou e sua empresa mais recente?";
  }
  if (locale === "es") {
    if (profile) {
      return `¡Modo candidato activado, ${profile.name}! Tu perfil (${profile.school}, ${profile.employer}) sigue guardado. Envía el enlace de una vacante cuando quieras.`;
    }
    return "¡Modo candidato activado! Primero, ¿cuál es tu nombre, la última universidad donde estudiaste y tu empresa más reciente?";
  }
  if (profile) {
    return `Switched to job seeker mode, ${profile.name}! Your profile (${profile.school}, ${profile.employer}) is still saved. Send me a job link whenever you're ready.`;
  }
  return "Switched to job seeker mode! First, what's your name, the last place you studied, and your most recent employer?";
}

export function botRecruiterPilotReply(locale: BotLocale): string {
  if (locale === "pt-BR") {
    return "Boas-vindas ao Piloto Founding Partner da Vouch ($49 pagamento único, válido até 31 mar 2027) para times internos de Talent Sourcing e contratação. Responda com o nome da sua empresa e seu e-mail corporativo para receber shortlists anônimos pré-avaliados por IA e sinalizados (FLAG) pelos colaboradores.";
  }
  if (locale === "es") {
    return "Te damos la bienvenida al Piloto Founding Partner de Vouch ($49 pago único, hasta el 31 mar 2027) para equipos internos de Talent Sourcing y contratación. Responde con el nombre de tu empresa y tu correo laboral para recibir listas cortas anónimas evaluadas por IA y marcadas con FLAG.";
  }
  return "Welcome to the Vouch Founding Partner Pilot ($49 one-time, runs until Mar 31, 2027) for in-house Talent Sourcers & hiring teams. Reply with your company name and work email to receive anonymized, AI-vetted & employee-FLAGged candidate shortlists.";
}

export function botDeleteReply(locale: BotLocale, deletedReferrer: boolean): string {
  if (locale === "pt-BR") {
    return deletedReferrer
      ? "Pronto. Seu perfil, CV, cadastro de colaborador e histórico de conversas na Vouch foram apagados permanentemente. Envie START quando quiser começar de novo."
      : "Pronto. Seu perfil, CV e histórico de conversas na Vouch foram apagados. Envie START quando quiser começar de novo.";
  }
  if (locale === "es") {
    return deletedReferrer
      ? "Listo. Tu perfil, CV, registro de referente e historial en Vouch se eliminaron permanentemente. Envía START cuando quieras volver a empezar."
      : "Listo. Tu perfil, CV e historial en Vouch se eliminaron. Envía START cuando quieras volver a empezar.";
  }
  return deletedReferrer
    ? "Done. Your Vouch profile, CV, referrer registration, and conversation data have been permanently deleted. Text START anytime if you want to begin again."
    : "Done. Your Vouch profile, CV, and conversation data have been deleted. Text START anytime if you want to begin again.";
}

export function botReportReply(locale: BotLocale): string {
  if (locale === "pt-BR") {
    return "Obrigado por nos avisar. Indicações na Vouch são sempre gratuitas — nunca pague ninguém por uma indicação. Registramos o alerta para análise e você pode responder REPORT a qualquer momento.";
  }
  if (locale === "es") {
    return "Gracias por avisarnos. Las referencias en Vouch son siempre gratis — nunca pagues a nadie por una referencia. Hemos marcado este caso para revisión y puedes responder REPORT en cualquier momento.";
  }
  return "Thanks for telling us. Referrals on Vouch are always free — never pay anyone for a referral. We have flagged this for review, and you can reply REPORT anytime to restrict a suspicious account.";
}

export function botSimDecisionReplies(params: {
  locale: BotLocale;
  decision: "YES" | "FLAG" | "NO";
  seekerName: string;
  company: string;
}): { referrerReply: string; seekerNotification: string } {
  const { locale, decision, seekerName, company } = params;

  if (locale === "pt-BR") {
    if (decision === "YES") {
      return {
        referrerReply: [
          "Obrigado por ajudar! 🎉",
          "",
          `Aqui estão os dados e CV de ${seekerName} por um link seguro (prévia de demonstração).`,
          `Faça a indicação pelo portal oficial interno da ${company} para respeitar a política da empresa e garantir seu bônus.`,
          "",
          "Você ganhou o selo Connector!",
        ].join("\n"),
        seekerNotification: `Ótima notícia! 🎉 Sua conexão na ${company} aceitou indicar você.\n\nO próximo passo é acompanhar o processo seletivo oficial da ${company}.`,
      };
    }
    if (decision === "FLAG") {
      return {
        referrerReply: [
          "Obrigado! Aqui está um link anônimo do Cartão de Fit para encaminhar ao seu time de Talent Sourcing (sem endosso pessoal): https://vouch.app/summary/sample-private",
          "Ele mostra o resumo e a aderência do candidato — nunca o contato ou CV. Seu time de Talent Sourcing pode entrar em contato pela Vouch.",
        ].join("\n\n"),
        seekerNotification: `Atualização: Seu resumo anônimo foi encaminhado para o time de Talent Sourcing da ${company}. Seus dados de contato continuam privados.`,
      };
    }
    return {
      referrerReply:
        "Sem problema — obrigado por avisar. Vamos atualizar o candidato com educação.",
      seekerNotification: `Sua conexão na ${company} não pôde ajudar nesta vaga agora. Envie outro link de vaga ou veja mais empresas em /companies.`,
    };
  }

  if (locale === "es") {
    if (decision === "YES") {
      return {
        referrerReply: [
          "¡Gracias por ayudar! 🎉",
          "",
          `Aquí tienes los datos y CV de ${seekerName} en un enlace seguro (vista de muestra).`,
          `Registra al candidato en el portal oficial de referidos de ${company} para cumplir con las normas internas y tu bono.`,
          "",
          "¡Ganaste la insignia Connector!",
        ].join("\n"),
        seekerNotification: `¡Excelente noticia! 🎉 Tu conexión en ${company} aceptó referirte.\n\nEl siguiente paso es continuar por el proceso oficial de ${company}.`,
      };
    }
    if (decision === "FLAG") {
      return {
        referrerReply: [
          "¡Gracias! Aquí tienes un enlace anónimo de Tarjeta de Ajuste para reenviar a tu equipo de Talent Sourcing (sin respaldo personal): https://vouch.app/summary/sample-private",
          "Muestra el resumen y ajuste del candidato — nunca sus datos de contacto ni su CV.",
        ].join("\n\n"),
        seekerNotification: `Actualización: Tu resumen anónimo fue enviado al equipo de Talent Sourcing de ${company}. Tus datos de contacto siguen privados.`,
      };
    }
    return {
      referrerReply:
        "Sin problema — gracias por avisar. Actualizaremos al candidato con amabilidad.",
      seekerNotification: `Tu conexión en ${company} no puede ayudar con esta vacante ahora. Envía otro enlace o revisa más empresas en /companies.`,
    };
  }

  if (decision === "YES") {
    return {
      referrerReply: [
        "Thank you for helping! 🎉",
        "",
        `Here are ${seekerName}'s details and CV through a secure link (sample preview).`,
        `Please submit the candidate through ${company}'s official referral portal so your company's referral policy and bonus process are respected.`,
        "",
        "You have earned a Connector badge!",
      ].join("\n"),
      seekerNotification: `Great news! 🎉 Your ${company} connection has agreed to refer you.\n\nYour next step is to follow up through ${company}'s application process.`,
    };
  }
  if (decision === "FLAG") {
    return {
      referrerReply: [
        "Thanks! Here is a secure anonymized Fit Card link you can forward to your Talent Sourcing team (zero personal endorsement made): https://vouch.app/summary/sample-private",
        "It shows the candidate's summary and fit — never their contact details or CV. Your Talent Sourcer can reach out through Vouch.",
      ].join("\n\n"),
      seekerNotification: `Update: Your anonymized profile summary was passed to ${company}'s Talent Sourcing team. Your contact details remain private.`,
    };
  }
  return {
    referrerReply: "No problem — thanks for letting us know. We'll update the candidate politely.",
    seekerNotification: `Your ${company} connection can't help with this role right now. Send another job link or check /companies for more connector companies.`,
  };
}
