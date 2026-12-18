/**
 * Lightweight, zero-dependency, SSR-safe i18n for Vouch (EN / PT-BR / ES).
 *
 * - Defaults to "en" during SSR so hydration always matches cleanly.
 * - Supports `?lang=pt` / `?lang=pt-BR` / `?lang=es` / `?lang=en` URL params
 *   for direct sharing in Brazilian Portuguese & Spanish communities, plus
 *   persists the user's choice in localStorage (`vouch_locale_v1`).
 */

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Locale = "en" | "pt-BR" | "es";

export const LOCALE_OPTIONS: { code: Locale; short: string; label: string }[] = [
  { code: "en", short: "EN", label: "English" },
  { code: "pt-BR", short: "PT", label: "Português (BR)" },
  { code: "es", short: "ES", label: "Español" },
];

export function normalizeLocale(raw: string | null | undefined): Locale | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  if (clean === "pt" || clean === "pt-br" || clean === "pt_br" || clean.startsWith("pt-")) {
    return "pt-BR";
  }
  if (clean === "es" || clean.startsWith("es-") || clean.startsWith("es_")) {
    return "es";
  }
  if (clean === "en" || clean.startsWith("en-") || clean.startsWith("en_")) {
    return "en";
  }
  return null;
}

const EN = {
  // Navigation & footer
  "nav.try": "Try it",
  "nav.refer": "For insiders",
  "nav.employers": "For talent sourcers",
  "nav.companies": "Companies",
  "nav.pricing": "Pricing",
  "footer.tagline": "Your next opportunity is one text away.",
  "footer.promisesTitle": "Our promises",
  "footer.promise1": "Referrals are always free. Vouch never pays referrers.",
  "footer.promise2": "Your details stay private until an insider says YES.",
  "footer.wrongTitle": "Something wrong?",
  "footer.reportPrefix": "Text REPORT at any time, or",
  "footer.deleteLink": "delete your data",
  "footer.story": "Why Vouch",
  "footer.mirror": "Live mirror",
  "footer.faq": "FAQ",
  "footer.changelog": "Changelog",
  "footer.privacy": "Privacy",
  "footer.terms": "Terms",

  // Home page
  "home.eyebrow": "Job referrals, by text",
  "home.heroStart": "You don't need to know someone.",
  "home.heroEmphasis": "We'll vouch.",
  "home.heroSubtitle":
    "Text Vouch a job link. We find a verified employee who shares your school or past employer and ask them to refer you — in about three texts.",
  "home.ctaStart": "Text START",
  "home.ctaBrowser": "Try in your browser",
  "home.ctaPath": "Referring or hiring? Pick your path ↓",
  "home.freeNote": "Free, always. Works on iMessage & SMS. No iPhone? Try the browser simulation.",
  "home.whyTitle": "Why referrals matter",
  "home.whySubtitle":
    "Most applications never reach a person. A referral does — but only if you already know someone. Vouch closes that network gap.",
  "home.whyLink": "Why we built Vouch →",
  "home.whereTitle": "Where we can refer you",
  "home.whereSubtitle": "Jobs at these companies have the best chance of a match.",
  "home.whereLink": "See all companies →",
  "home.whereFootnote":
    "✓ A verified employee has signed up to refer. The rest are examples for the demo.",
  "home.faqTitle": "Common questions",
  "home.faqLink": "All questions →",
  "home.trustTitle": "Trust & safety",
  "home.insiderBanner": "Work somewhere great? Help someone from your school get in.",
  "home.insiderCta": "Become a referrer",

  // /try page
  "try.eyebrow": "Simulator",
  "try.title": "Try the conversation",
  "try.subtitle":
    "This is exactly how Vouch feels over text. Start with START, then follow along — or tap the suggestions.",
  "try.attachCv": "Attach CV (PDF)",
  "try.cvEyebrow": "Smarter Fit · Real CV Review",
  "try.cvTitle": "Upload your real CV (PDF) for an honest fit check",
  "try.cvBody":
    "Send any LinkedIn or company job link in the chat and upload your PDF CV (or attach it directly in iMessage). Vouch reads your real skills and projects — raw PDFs are discarded immediately for privacy.",
  "try.cvButton": "Upload your CV (PDF)",
  "try.sampleReport": "See sample report",
  "try.jumpReport": "Your Fit Report is ready — Jump to card ↓",
  "try.jumpReportWithCard": "Your Fit Report & Shareable Card are ready — Jump to card ↓",
  "try.inputPlaceholder": "Text message or job link",
  "try.startPrompt": "Text START to begin",
  "try.startOver": "Start over",

  // /refer page
  "refer.eyebrow": "For employees",
  "refer.title": "Keep 100% of your company's referral bonus",
  "refer.subtitle":
    "Most enterprises pay $1,000–$5,000+ when someone you refer gets hired. Vouch texts you pre-screened candidates from your school or past employer — reply in 30 seconds:",
  "refer.yesDesc":
    "Refer via your company's official internal portal (Workday, SuccessFactors, Taleo) and keep 100% of your employer's bonus.",
  "refer.flagDesc":
    "Don't know them personally? Pass an anonymized fit card to your Talent Sourcing team — zero personal endorsement required.",
  "refer.noDesc": "Decline politely. No hard feelings.",
  "refer.complianceLine":
    "100% HR-compliant · max 2 vetted texts/month · text STOP or DELETE anytime. Work email is deleted immediately after verification (or verify with LinkedIn).",
  "refer.roleCheckLabel": "Compliance check — your role",
  "refer.roleEmployee": "Employee (Insider)",
  "refer.roleSourcer": "Talent Sourcer / HR",
  "refer.sourcerTitle": "100% Enterprise Referral Policy Compliance",
  "refer.sourcerBody":
    "Because internal HR, recruiters, and hiring managers are usually excluded from employee referral bonuses, Vouch gives in-house Talent Sourcers & TA teams a dedicated, compliant pipeline of AI-vetted and employee-FLAGged candidates instead.",
  "refer.sourcerCta": "Go to Talent Sourcing Pilot →",
  "refer.verifyMethodLabel": "Choose how to verify",
  "refer.workEmailTab": "Work email",
  "refer.linkedinTab": "LinkedIn (no work email)",
  "refer.nameLabel": "Your name",
  "refer.companyLabel": "Company",
  "refer.phoneLabel": "Personal mobile (iMessage or SMS — never your work phone)",
  "refer.submitEmail": "Verify my work email",
  "refer.submitLinkedIn": "Join with LinkedIn",

  // /employers page
  "employers.eyebrow": "For in-house Talent Sourcers & hiring teams",
  "employers.title": "Warm, AI-vetted talent your own team flags",
  "employers.subtitle":
    "Skip cold LinkedIn InMails and external agency fees. Receive anonymized, pre-screened candidate cards that your employees reviewed or FLAGged — 100% compliant with internal referral rules.",
  "employers.ctaPilot": "Join Founding Partner Pilot ($49)",

  // /pricing page
  "pricing.eyebrow": "Pricing",
  "pricing.title": "Free for job seekers and insiders. Employers fund the platform.",
  "pricing.banner":
    "Referrers always have 100% free access and keep 100% of their company's official referral bonus. Referrals are always free for job seekers.",
} as const;

export type TranslationKey = keyof typeof EN;

const PT_BR: Record<TranslationKey, string> = {
  "nav.try": "Testar agora",
  "nav.refer": "Para colaboradores",
  "nav.employers": "Para Talent Sourcing",
  "nav.companies": "Empresas",
  "nav.pricing": "Preços",
  "footer.tagline": "Sua próxima oportunidade a uma mensagem de distância.",
  "footer.promisesTitle": "Nossos compromissos",
  "footer.promise1": "Indicações são sempre grátis. A Vouch nunca paga quem indica.",
  "footer.promise2": "Seus dados ficam privados até um colaborador responder YES.",
  "footer.wrongTitle": "Algo errado?",
  "footer.reportPrefix": "Envie REPORT a qualquer momento, ou",
  "footer.deleteLink": "apague seus dados",
  "footer.story": "Por que a Vouch",
  "footer.mirror": "Espelho ao vivo",
  "footer.faq": "Perguntas frequentes",
  "footer.changelog": "Novidades",
  "footer.privacy": "Privacidade",
  "footer.terms": "Termos",

  "home.eyebrow": "Indicações de emprego por mensagem",
  "home.heroStart": "Você não precisa conhecer alguém lá dentro.",
  "home.heroEmphasis": "A gente indica.",
  "home.heroSubtitle":
    "Envie o link da vaga para a Vouch. Encontramos um colaborador verificado da sua faculdade ou ex-empresa e pedimos uma indicação — em cerca de três mensagens.",
  "home.ctaStart": "Enviar START",
  "home.ctaBrowser": "Testar no navegador",
  "home.ctaPath": "Quer indicar ou contratar? Escolha seu caminho ↓",
  "home.freeNote":
    "Sempre grátis. Funciona no iMessage e SMS. Sem iPhone? Use a simulação no navegador.",
  "home.whyTitle": "Por que indicações fazem diferença",
  "home.whySubtitle":
    "A maioria das candidaturas nunca chega a uma pessoa real. Uma indicação chega — mas só se você já conhece alguém. A Vouch fecha essa lacuna.",
  "home.whyLink": "Por que criamos a Vouch →",
  "home.whereTitle": "Onde podemos indicar você",
  "home.whereSubtitle": "Vagas nestas empresas têm a maior chance de conexão.",
  "home.whereLink": "Ver todas as empresas →",
  "home.whereFootnote":
    "✓ Um colaborador verificado já se cadastrou para indicar. Os demais são exemplos de demonstração.",
  "home.faqTitle": "Dúvidas frequentes",
  "home.faqLink": "Todas as dúvidas →",
  "home.trustTitle": "Segurança e privacidade",
  "home.insiderBanner": "Trabalha em um lugar incrível? Ajude alguém da sua faculdade a entrar.",
  "home.insiderCta": "Quero indicar pessoas",

  "try.eyebrow": "Simulador",
  "try.title": "Experimente a conversa",
  "try.subtitle":
    "É exatamente assim que a Vouch funciona por mensagem. Comece com START — ou toque nas sugestões abaixo.",
  "try.attachCv": "Anexar CV (PDF)",
  "try.cvEyebrow": "Smarter Fit · Análise Real de CV",
  "try.cvTitle": "Envie seu CV (PDF) para uma análise real de aderência",
  "try.cvBody":
    "Mande o link da vaga (LinkedIn ou site da empresa) no chat e anexe seu currículo em PDF. A Vouch analisa suas habilidades reais e descarta o arquivo imediatamente para sua privacidade.",
  "try.cvButton": "Enviar meu CV (PDF)",
  "try.sampleReport": "Ver relatório de exemplo",
  "try.jumpReport": "Seu Relatório de Fit está pronto — Ver abaixo ↓",
  "try.jumpReportWithCard": "Seu Relatório de Fit e Cartão Compartilhável estão prontos — Ver ↓",
  "try.inputPlaceholder": "Digite uma mensagem ou cole o link da vaga",
  "try.startPrompt": "Envie START para começar",
  "try.startOver": "Recomeçar",

  "refer.eyebrow": "Para colaboradores",
  "refer.title": "Fique com 100% do bônus de indicação da sua empresa",
  "refer.subtitle":
    "Muitas empresas pagam de US$ 1.000 a US$ 5.000+ quando alguém que você indicou é contratado. A Vouch envia apenas candidatos pré-avaliados da sua faculdade ou ex-empresa — responda em 30 segundos:",
  "refer.yesDesc":
    "Indique pelo portal oficial interno da sua empresa (Workday, SuccessFactors, Taleo) e fique com 100% do bônus.",
  "refer.flagDesc":
    "Não conhece a pessoa? Encaminhe um cartão anônimo para o time de Talent Sourcing — sem precisar endossar pessoalmente.",
  "refer.noDesc": "Recuse com educação. Sem compromisso.",
  "refer.complianceLine":
    "100% compatível com compliance de RH · no máximo 2 mensagens/mês · envie STOP ou DELETE quando quiser. Seu e-mail corporativo é apagado logo após o código (ou use o LinkedIn).",
  "refer.roleCheckLabel": "Verificação de compliance — seu papel",
  "refer.roleEmployee": "Colaborador (Insider)",
  "refer.roleSourcer": "Talent Sourcer / RH",
  "refer.sourcerTitle": "100% em conformidade com políticas internas de indicação",
  "refer.sourcerBody":
    "Como profissionais de RH, recrutadores e gestores da vaga normalmente não podem receber bônus de indicação, a Vouch oferece um canal dedicado e seguro para times internos de Talent Sourcing receberem candidatos pré-avaliados e sinalizados (FLAG).",
  "refer.sourcerCta": "Ir para o Piloto de Talent Sourcing →",
  "refer.verifyMethodLabel": "Escolha como verificar",
  "refer.workEmailTab": "E-mail corporativo",
  "refer.linkedinTab": "LinkedIn (sem e-mail corporativo)",
  "refer.nameLabel": "Seu nome",
  "refer.companyLabel": "Empresa",
  "refer.phoneLabel": "Celular pessoal (iMessage ou SMS — nunca seu telefone corporativo)",
  "refer.submitEmail": "Verificar meu e-mail corporativo",
  "refer.submitLinkedIn": "Entrar com LinkedIn",

  "employers.eyebrow": "Para times internos de Talent Sourcing e contratação",
  "employers.title": "Talentos pré-avaliados por IA e sinalizados pela sua equipe",
  "employers.subtitle":
    "Esqueça InMails frios e taxas de consultorias externas. Receba cartões anônimos de candidatos pré-triados que seus colaboradores revisaram ou marcaram com FLAG — 100% em compliance.",
  "employers.ctaPilot": "Participar do Piloto Founding Partner ($49)",

  "pricing.eyebrow": "Preços",
  "pricing.title": "Grátis para candidatos e colaboradores. Empresas financiam a plataforma.",
  "pricing.banner":
    "Colaboradores têm acesso 100% gratuito e ficam com 100% do bônus oficial da empresa. Indicações são sempre gratuitas para quem busca emprego.",
};

const ES: Record<TranslationKey, string> = {
  "nav.try": "Pruébalo",
  "nav.refer": "Para empleados",
  "nav.employers": "Para Talent Sourcing",
  "nav.companies": "Empresas",
  "nav.pricing": "Precios",
  "footer.tagline": "Tu próxima oportunidad a un mensaje de distancia.",
  "footer.promisesTitle": "Nuestras promesas",
  "footer.promise1": "Las referencias son siempre gratis. Vouch nunca paga a quien refiere.",
  "footer.promise2": "Tus datos permanecen privados hasta que un empleado responda YES.",
  "footer.wrongTitle": "¿Algo salió mal?",
  "footer.reportPrefix": "Envía REPORT en cualquier momento, o",
  "footer.deleteLink": "elimina tus datos",
  "footer.story": "Por qué Vouch",
  "footer.mirror": "Espejo en vivo",
  "footer.faq": "Preguntas frecuentes",
  "footer.changelog": "Novedades",
  "footer.privacy": "Privacidad",
  "footer.terms": "Términos",

  "home.eyebrow": "Referencias laborales por mensaje",
  "home.heroStart": "No necesitas conocer a alguien dentro.",
  "home.heroEmphasis": "Nosotros te respaldamos.",
  "home.heroSubtitle":
    "Envía el enlace de la vacante a Vouch. Encontramos un empleado verificado de tu universidad o antigua empresa y le pedimos que te refiera — en unos tres mensajes.",
  "home.ctaStart": "Enviar START",
  "home.ctaBrowser": "Probar en el navegador",
  "home.ctaPath": "¿Quieres referir o contratar? Elige tu ruta ↓",
  "home.freeNote":
    "Gratis siempre. Funciona en iMessage y SMS. ¿Sin iPhone? Prueba la simulación web.",
  "home.whyTitle": "Por qué importan las referencias",
  "home.whySubtitle":
    "La mayoría de las postulaciones nunca llegan a una persona. Una referencia sí — pero solo si ya conoces a alguien. Vouch cierra esa brecha.",
  "home.whyLink": "Por qué creamos Vouch →",
  "home.whereTitle": "Dónde podemos referirte",
  "home.whereSubtitle": "Las vacantes en estas empresas tienen la mayor probabilidad de conexión.",
  "home.whereLink": "Ver todas las empresas →",
  "home.whereFootnote":
    "✓ Un empleado verificado ya se registró para referir. El resto son ejemplos de demostración.",
  "home.faqTitle": "Preguntas frecuentes",
  "home.faqLink": "Todas las preguntas →",
  "home.trustTitle": "Confianza y seguridad",
  "home.insiderBanner": "¿Trabajas en un gran lugar? Ayuda a alguien de tu universidad a entrar.",
  "home.insiderCta": "Convertirme en referente",

  "try.eyebrow": "Simulador",
  "try.title": "Prueba la conversación",
  "try.subtitle":
    "Así es exactamente como se siente Vouch por mensaje. Empieza con START — o toca las sugerencias.",
  "try.attachCv": "Adjuntar CV (PDF)",
  "try.cvEyebrow": "Smarter Fit · Revisión real de CV",
  "try.cvTitle": "Sube tu CV real (PDF) para un análisis honesto de ajuste",
  "try.cvBody":
    "Envía cualquier enlace de LinkedIn o portal de empleo y sube tu CV en PDF. Vouch lee tus habilidades reales y elimina el PDF inmediatamente para proteger tu privacidad.",
  "try.cvButton": "Subir tu CV (PDF)",
  "try.sampleReport": "Ver reporte de ejemplo",
  "try.jumpReport": "Tu Reporte de Ajuste está listo — Ver abajo ↓",
  "try.jumpReportWithCard": "Tu Reporte de Ajuste y Tarjeta Compartible están listos — Ver ↓",
  "try.inputPlaceholder": "Escribe un mensaje o pega el enlace de la vacante",
  "try.startPrompt": "Envía START para comenzar",
  "try.startOver": "Empezar de nuevo",

  "refer.eyebrow": "Para empleados",
  "refer.title": "Quédate con el 100% del bono de referidos de tu empresa",
  "refer.subtitle":
    "La mayoría de las empresas pagan entre $1,000 y $5,000+ cuando alguien que refieres es contratado. Vouch te envía candidatos prefiltrados de tu universidad o antigua empresa — responde en 30 segundos:",
  "refer.yesDesc":
    "Refiere a través del portal oficial interno de tu empresa (Workday, SuccessFactors, Taleo) y quédate con el 100% del bono.",
  "refer.flagDesc":
    "¿No conoces a la persona? Pasa una tarjeta anónima a tu equipo de Talent Sourcing — sin necesidad de respaldo personal.",
  "refer.noDesc": "Rechaza amablemente. Sin compromiso.",
  "refer.complianceLine":
    "100% compatible con políticas de RR. HH. · máx. 2 mensajes/mes · envía STOP o DELETE cuando quieras. Tu correo laboral se elimina tras el código (o verifica con LinkedIn).",
  "refer.roleCheckLabel": "Control de cumplimiento — tu rol",
  "refer.roleEmployee": "Empleado (Insider)",
  "refer.roleSourcer": "Talent Sourcer / RR. HH.",
  "refer.sourcerTitle": "100% cumplimiento de políticas corporativas de referidos",
  "refer.sourcerBody":
    "Dado que RR. HH., reclutadores y gerentes contratantes suelen estar excluidos de bonos por referidos, Vouch ofrece a los equipos internos de Talent Sourcing un canal dedicado con candidatos preevaluados por IA y marcados con FLAG.",
  "refer.sourcerCta": "Ir al Piloto de Talent Sourcing →",
  "refer.verifyMethodLabel": "Elige cómo verificar",
  "refer.workEmailTab": "Correo laboral",
  "refer.linkedinTab": "LinkedIn (sin correo laboral)",
  "refer.nameLabel": "Tu nombre",
  "refer.companyLabel": "Empresa",
  "refer.phoneLabel": "Móvil personal (iMessage o SMS — nunca tu teléfono laboral)",
  "refer.submitEmail": "Verificar mi correo laboral",
  "refer.submitLinkedIn": "Unirme con LinkedIn",

  "employers.eyebrow": "Para equipos internos de Talent Sourcing y contratación",
  "employers.title": "Talento preevaluado por IA que tu propio equipo destaca",
  "employers.subtitle":
    "Olvídate de los InMails fríos y las comisiones de agencias externas. Recibe tarjetas anónimas de candidatos revisados o marcados con FLAG por tus empleados — 100% en cumplimiento.",
  "employers.ctaPilot": "Unirse al Piloto Founding Partner ($49)",

  "pricing.eyebrow": "Precios",
  "pricing.title": "Gratis para candidatos y empleados. Las empresas financian la plataforma.",
  "pricing.banner":
    "Los referentes siempre tienen acceso 100% gratuito y conservan el 100% del bono oficial de su empresa. Las referencias son siempre gratis para quienes buscan empleo.",
};

const DICTIONARIES: Record<Locale, Record<TranslationKey, string>> = {
  en: EN,
  "pt-BR": PT_BR,
  es: ES,
};

export function translate(locale: Locale, key: TranslationKey): string {
  return DICTIONARIES[locale]?.[key] ?? EN[key];
}

type I18nContextValue = {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: TranslationKey) => string;
};

const I18nContext = createContext<I18nContextValue>({
  locale: "en",
  setLocale: () => {},
  t: (key) => EN[key],
});

const STORAGE_KEY = "vouch_locale_v1";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromQuery = normalizeLocale(params.get("lang"));
      if (fromQuery) {
        setLocaleState(fromQuery);
        window.localStorage.setItem(STORAGE_KEY, fromQuery);
        document.documentElement.lang = fromQuery;
        return;
      }
      const saved = normalizeLocale(window.localStorage.getItem(STORAGE_KEY));
      if (saved) {
        setLocaleState(saved);
        document.documentElement.lang = saved;
      }
    } catch {
      // Ignore restricted storage
    }
  }, []);

  function setLocale(next: Locale) {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      document.documentElement.lang = next;
    } catch {
      // Ignore restricted storage
    }
  }

  return (
    <I18nContext.Provider value={{ locale, setLocale, t: (key) => translate(locale, key) }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
