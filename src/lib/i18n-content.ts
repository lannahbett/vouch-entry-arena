/**
 * Complete EN / PT-BR / ES localized structured content for Vouch's UI components:
 * - Welcome Tour modal (Seen-inspired interactive onboarding for visitors & judges)
 * - Guided Walkthrough ("Pick your path — Which one are you?")
 * - Home hero phone demo, Problem Stats, Trust Promises, Scan-to-Text
 * - Live Activity Strip, Feedback Widget, FAQ groups, and Pricing cards
 */

import type { Locale } from "./i18n";
import {
  SITE,
  type FaqGroup,
  type PriceTier,
  type Turn,
  type WalkthroughTrack,
} from "./vouch-data";

export type WelcomeTourStep = {
  eyebrow: string;
  title: string;
  body: string;
  highlights: string[];
  actionLabel: string;
  actionTo: "/story" | "/try" | "/refer" | "/employers" | "/changelog" | "/mirror";
};

export type WelcomeTourContent = {
  headerButton: string;
  title: string;
  subtitle: string;
  privateBadge: string;
  quickLinks: {
    walkthrough: string;
    walkthroughSub: string;
    simulator: string;
    simulatorSub: string;
    story: string;
    storySub: string;
    changelog: string;
    changelogSub: string;
    mirror: string;
    mirrorSub: string;
  };
  startButton: string;
  skipButton: string;
  stepOf: (step: number, total: number) => string;
  backButton: string;
  nextButton: string;
  finishButton: string;
  hubButton: string;
  steps: WelcomeTourStep[];
};

const WELCOME_TOUR_CONTENT: Record<Locale, WelcomeTourContent> = {
  en: {
    headerButton: "Welcome tour",
    title: "Welcome to Vouch",
    subtitle: "You don't need to know someone. We'll vouch.",
    privateBadge: "Private by design",
    quickLinks: {
      walkthrough: "Guided Walkthrough (5 steps)",
      walkthroughSub: "See how Seekers, Insiders & Talent Sourcers work together",
      simulator: "Try Browser Simulator",
      simulatorSub: "No iPhone needed — test the full chat & PDF CV fit check",
      story: "Why Vouch (Our Story)",
      storySub: "Why 75–80% of resumes get filtered out & how referrals fix it",
      changelog: "Build Changelog (v0.1 → v0.7)",
      changelogSub: "For judges & builders — every shipped version & user feedback fix",
      mirror: "Live Redacted Mirror",
      mirrorSub: "See real anonymized conversations flowing through Vouch",
    },
    startButton: "Start guided tour",
    skipButton: "Skip for now",
    stepOf: (s, t) => `Step ${s} of ${t}`,
    backButton: "Back",
    nextButton: "Next",
    finishButton: "Start exploring",
    hubButton: "All shortcuts",
    steps: [
      {
        eyebrow: "1 · Why Vouch",
        title: "Closing the referral gap over text",
        body: "30–40% of corporate hires come from referrals, even though referrals are only ~7% of applicants. Most talented candidates get ghosted simply because they don't already know someone inside.",
        highlights: [
          "No app to download, no account required, strictly free for job seekers.",
          "Matches you with verified insiders who share your school or a past employer.",
          "Zero-retention corporate email verification & instant STOP / DELETE privacy.",
        ],
        actionLabel: "Read Why Vouch →",
        actionTo: "/story",
      },
      {
        eyebrow: "2 · For Job Seekers (iPhone OR Browser)",
        title: "Two ways to experience Vouch right now",
        body: `Have iMessage or SMS? Text START to ${SITE.linqNumberDisplay}. Don't have an iPhone or US number? Open the interactive Browser Simulator at /try — it runs the exact same AI engine and PDF CV review.`,
        highlights: [
          "Text START (or Olá / Hola) → share your name, school & last employer.",
          "Send any job link + optional PDF CV to get an honest Smarter Fit report.",
          "Reply ASK to request a private referral — your contact details stay hidden until YES.",
        ],
        actionLabel: "Open Browser Simulator →",
        actionTo: "/try",
      },
      {
        eyebrow: "3 · For Verified Insiders (Referrers)",
        title: "Keep 100% of your company's referral bonus",
        body: "Verify once at /refer with your work email (deleted immediately after one 6-digit code) or LinkedIn. Vouch texts you at most 1–2 pre-screened matches per month — reply in 30 seconds.",
        highlights: [
          "YES — unlock candidate details & submit via your company's official portal.",
          "FLAG — pass an anonymized Fit Card to Talent Sourcing with zero personal endorsement.",
          "Text QUEUE to check waiting candidates or DEMO to practice a live card anytime.",
        ],
        actionLabel: "See Referrer Page →",
        actionTo: "/refer",
      },
      {
        eyebrow: "4 · For Talent Sourcers & Hiring Teams",
        title: "100% HR-compliant warm talent pipeline",
        body: "Internal HR and recruiters can't claim employee bonuses — so Vouch routes Talent Sourcers to a dedicated pipeline of AI-vetted, employee-FLAGged anonymized candidate cards.",
        highlights: [
          "Skip <5% cold InMail reply rates and external agency fees.",
          "Every candidate card is pre-screened for role fit before reaching your team.",
          "$49 Founding Partner Pilot funds the platform so referrals stay 100% free.",
        ],
        actionLabel: "Explore Talent Sourcing →",
        actionTo: "/employers",
      },
      {
        eyebrow: "5 · For Judges & Builders",
        title: "Live proof, telemetry & build changelog",
        body: "Track every iteration we shipped from real user & iPhone/RCS feedback — from v0.1 simulator to v0.7 multilingual AI, PDF CV reading, Upstash persistence, and full security hardening.",
        highlights: [
          "Changelog (/changelog): full version history & real-user feedback improvements.",
          "Live Mirror (/mirror): redacted real conversations with PII automatically stripped.",
          "Try switching EN | PT | ES in the top header — both the site and text bot adapt!",
        ],
        actionLabel: "Open Build Changelog →",
        actionTo: "/changelog",
      },
    ],
  },
  "pt-BR": {
    headerButton: "Tour guiado",
    title: "Boas-vindas à Vouch",
    subtitle: "Você não precisa conhecer alguém lá dentro. A gente indica.",
    privateBadge: "Privado por padrão",
    quickLinks: {
      walkthrough: "Tour Guiado (5 passos)",
      walkthroughSub: "Entenda como Candidatos, Colaboradores e Talent Sourcing se conectam",
      simulator: "Testar no Simulador Web",
      simulatorSub: "Sem iPhone? Teste o chat completo e a análise de CV em PDF agora",
      story: "Por que a Vouch (Nossa História)",
      storySub: "Por que 75–80% dos currículos somem na triagem e como indicações resolvem",
      changelog: "Changelog e Versões (v0.1 → v0.7)",
      changelogSub: "Para jurados e builders — cada versão entregue com feedback real",
      mirror: "Espelho ao Vivo Anonimizado",
      mirrorSub: "Veja conversas reais anonimizadas passando pela Vouch",
    },
    startButton: "Iniciar tour guiado",
    skipButton: "Pular por enquanto",
    stepOf: (s, t) => `Passo ${s} de ${t}`,
    backButton: "Voltar",
    nextButton: "Próximo",
    finishButton: "Começar a explorar",
    hubButton: "Ver atalhos",
    steps: [
      {
        eyebrow: "1 · Por que a Vouch",
        title: "Fechando a barreira das indicações por mensagem",
        body: "De 30% a 40% das contratações vêm de indicações, mesmo representando só ~7% das candidaturas. Bons profissionais ficam sem resposta apenas por não conhecerem ninguém lá dentro.",
        highlights: [
          "Sem baixar aplicativo, sem criar conta e 100% grátis para candidatos.",
          "Conecta você a colaboradores verificados da sua faculdade ou ex-empresa.",
          "E-mail corporativo deletado na hora após verificação e comandos STOP / DELETE.",
        ],
        actionLabel: "Ler Por que a Vouch →",
        actionTo: "/story",
      },
      {
        eyebrow: "2 · Para Candidatos (iPhone OU Navegador)",
        title: "Duas formas de testar a Vouch agora mesmo",
        body: `Tem iMessage ou SMS? Envie START (ou Olá) para ${SITE.linqNumberDisplay}. Não tem iPhone? Abra o Simulador no Navegador em /try — ele usa exatamente o mesmo motor de IA e leitura de CV em PDF.`,
        highlights: [
          "Envie START ou Olá → informe seu nome, faculdade e última empresa.",
          "Mande qualquer link de vaga + CV em PDF opcional para ver seu Relatório de Fit.",
          "Responda ASK (ou PEDIR) — seus contatos ficam ocultos até o colaborador responder YES.",
        ],
        actionLabel: "Abrir Simulador Web →",
        actionTo: "/try",
      },
      {
        eyebrow: "3 · Para Colaboradores (Insiders)",
        title: "Fique com 100% do bônus de indicação da sua empresa",
        body: "Cadastre-se uma vez em /refer com seu e-mail corporativo (apagado logo após o código de 6 dígitos) ou LinkedIn. Receba no máximo 1–2 mensagens/mês e responda em 30 segundos.",
        highlights: [
          "YES — receba os dados do candidato e indique pelo portal oficial da sua empresa.",
          "FLAG — envie um Cartão de Fit anônimo ao time de Talent Sourcing sem endosso pessoal.",
          "Envie QUEUE (FILA) para ver candidatos aguardando ou DEMO para praticar agora.",
        ],
        actionLabel: "Ver página Para Colaboradores →",
        actionTo: "/refer",
      },
      {
        eyebrow: "4 · Para Talent Sourcing e RH",
        title: "Pipeline aquecido e 100% em compliance com RH",
        body: "RH e recrutadores normalmente não recebem bônus de indicação — por isso a Vouch oferece um canal dedicado com cartões anônimos pré-avaliados por IA e sinalizados (FLAG) pelos colaboradores.",
        highlights: [
          "Esqueça InMails frios (<5% de resposta) e altas taxas de consultorias.",
          "Cada candidato já chega pré-triado para a vaga antes de falar com seu time.",
          "O Piloto Founding Partner ($49) financia a plataforma para manter indicações gratuitas.",
        ],
        actionLabel: "Conhecer Talent Sourcing →",
        actionTo: "/employers",
      },
      {
        eyebrow: "5 · Para Jurados e Builders",
        title: "Provas ao vivo, métricas reais e Changelog",
        body: "Acompanhe cada versão construída a partir de testes reais no iPhone/RCS e feedback de usuários — do simulador v0.1 até a v0.7 multilíngue com leitura de PDF, Upstash e auditoria de segurança.",
        highlights: [
          "Changelog (/changelog): histórico completo de versões e melhorias por feedback.",
          "Espelho ao Vivo (/mirror): conversas reais com dados pessoais removidos automaticamente.",
          "Alterne EN | PT | ES no topo — tanto o site quanto o robô de mensagens mudam de idioma!",
        ],
        actionLabel: "Abrir Changelog →",
        actionTo: "/changelog",
      },
    ],
  },
  es: {
    headerButton: "Tour guiado",
    title: "Te damos la bienvenida a Vouch",
    subtitle: "No necesitas conocer a alguien dentro. Nosotros te respaldamos.",
    privateBadge: "Privado por diseño",
    quickLinks: {
      walkthrough: "Recorrido Guiado (5 pasos)",
      walkthroughSub: "Descubre cómo funcionan Candidatos, Empleados y Talent Sourcing",
      simulator: "Probar Simulador Web",
      simulatorSub: "Sin iPhone — prueba el chat completo y el análisis de CV en PDF",
      story: "Por qué Vouch (Nuestra Historia)",
      storySub: "Por qué el 75–80% de los CV se filtran y cómo las referencias lo resuelven",
      changelog: "Historial de Versiones (v0.1 → v0.7)",
      changelogSub: "Para jueces y builders — cada versión lanzada con feedback real",
      mirror: "Espejo en Vivo Anonimizado",
      mirrorSub: "Mira conversaciones reales anonimizadas pasando por Vouch",
    },
    startButton: "Iniciar recorrido guiado",
    skipButton: "Omitir por ahora",
    stepOf: (s, t) => `Paso ${s} de ${t}`,
    backButton: "Atrás",
    nextButton: "Siguiente",
    finishButton: "Empezar a explorar",
    hubButton: "Ver accesos",
    steps: [
      {
        eyebrow: "1 · Por qué Vouch",
        title: "Cerrando la brecha de referencias por mensaje",
        body: "Entre el 30% y 40% de las contrataciones vienen de referencias, aunque solo son ~7% de los postulantes. Mucho talento queda fuera simplemente por no conocer a alguien dentro.",
        highlights: [
          "Sin descargar apps, sin crear cuenta y 100% gratis para quienes buscan empleo.",
          "Te conecta con empleados verificados de tu universidad o antigua empresa.",
          "Verificación de correo laboral sin retención y comandos STOP / DELETE al instante.",
        ],
        actionLabel: "Leer Por qué Vouch →",
        actionTo: "/story",
      },
      {
        eyebrow: "2 · Para Candidatos (iPhone O Navegador)",
        title: "Dos formas de probar Vouch ahora mismo",
        body: `¿Tienes iMessage o SMS? Envía START (o Hola) al ${SITE.linqNumberDisplay}. ¿Sin iPhone? Abre el Simulador Web en /try — usa exactamente el mismo motor de IA y lectura de CV en PDF.`,
        highlights: [
          "Envía START o Hola → comparte tu nombre, universidad y última empresa.",
          "Pega cualquier enlace de vacante + CV en PDF opcional para recibir tu Reporte de Ajuste.",
          "Responde ASK (o PEDIR) — tus datos quedan privados hasta que respondan YES.",
        ],
        actionLabel: "Abrir Simulador Web →",
        actionTo: "/try",
      },
      {
        eyebrow: "3 · Para Empleados Verificados (Insiders)",
        title: "Quédate con el 100% del bono de referidos de tu empresa",
        body: "Verifícate una vez en /refer con tu correo laboral (eliminado al instante tras el código de 6 dígitos) o LinkedIn. Recibe máximo 1–2 mensajes al mes y responde en 30 segundos.",
        highlights: [
          "YES — recibe los datos del candidato y refiérelo por el portal oficial de tu empresa.",
          "FLAG — pasa una Tarjeta de Ajuste anónima a Talent Sourcing sin respaldo personal.",
          "Envía QUEUE (COLA) para ver candidatos esperando o DEMO para practicar ahora.",
        ],
        actionLabel: "Ver página Para Empleados →",
        actionTo: "/refer",
      },
      {
        eyebrow: "4 · Para Talent Sourcing y Equipos de Contratación",
        title: "Talento cálido y 100% compatible con RR. HH.",
        body: "RR. HH. y reclutadores internos suelen estar excluidos de bonos — por eso Vouch les ofrece un canal dedicado con tarjetas anónimas evaluadas por IA y marcadas con FLAG por sus empleados.",
        highlights: [
          "Evita InMails fríos (<5% de respuesta) y comisiones de agencias externas.",
          "Cada candidato llega preevaluado para la vacante antes de llegar a tu equipo.",
          "El Piloto Founding Partner ($49) financia la plataforma para que referir sea gratis.",
        ],
        actionLabel: "Explorar Talent Sourcing →",
        actionTo: "/employers",
      },
      {
        eyebrow: "5 · Para Jueces y Builders",
        title: "Pruebas en vivo, métricas reales y Changelog",
        body: "Sigue cada iteración construida con feedback real de usuarios en iPhone/RCS — desde el simulador v0.1 hasta v0.7 multilingüe con lectura de PDF, Upstash y auditoría de seguridad.",
        highlights: [
          "Changelog (/changelog): historial completo de versiones y mejoras por feedback.",
          "Espejo en Vivo (/mirror): conversaciones reales con datos personales anonimizados.",
          "Cambia entre EN | PT | ES arriba — ¡tanto el sitio como el bot se adaptan!",
        ],
        actionLabel: "Abrir Changelog →",
        actionTo: "/changelog",
      },
    ],
  },
};

export const OPEN_TOUR_EVENT = "vouch:open-tour";

export function openWelcomeTour() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_TOUR_EVENT));
  }
}

export function getWelcomeTourContent(locale: Locale): WelcomeTourContent {
  return WELCOME_TOUR_CONTENT[locale] ?? WELCOME_TOUR_CONTENT.en;
}

/* ---------- Guided Walkthrough ("Pick your path — Which one are you?") ---------- */

export type WalkthroughUiCopy = {
  eyebrow: string;
  heading: string;
  stepOf: (step: number, total: number) => string;
  back: string;
  next: string;
  tracks: WalkthroughTrack[];
};

const WALKTHROUGH_BY_LOCALE: Record<Locale, WalkthroughUiCopy> = {
  en: {
    eyebrow: "Pick your path",
    heading: "Which one are you?",
    stepOf: (s, t) => `Step ${s} of ${t}`,
    back: "Back",
    next: "Next step",
    tracks: [
      {
        id: "seeker",
        label: "I'm looking for a job",
        summary:
          "Get referred by a verified employee who shares your school or past employer. Free.",
        steps: [
          {
            title: "Text START",
            body: `Send START to ${SITE.linqNumberDisplay} on iMessage or SMS. No iPhone? Use the browser simulation.`,
          },
          {
            title: "Tell us about you",
            body: "Reply with your name, last school and most recent employer — one text.",
          },
          {
            title: "Send a job link",
            body: "Vouch reads the role, shows your fit, and finds an insider you have something in common with.",
          },
          {
            title: "Reply ASK",
            body: "The insider gets a private request. You hear back by text when they answer.",
          },
        ],
        cta: { label: "Try it in your browser", to: "/try" },
      },
      {
        id: "insider",
        label: "I work at a company",
        summary: "Help people from your school or past employer get in, with one short reply.",
        steps: [
          {
            title: "Sign up with your work email or LinkedIn",
            body: "We check where you work so seekers know you're real — work email is deleted immediately after one code.",
          },
          {
            title: "Get at most 1–2 texts a month",
            body: "Each one is a short summary of a candidate who shares your school or past employer (or text QUEUE / DEMO anytime).",
          },
          {
            title: "Reply YES, FLAG or NO",
            body: "YES shares their CV for your company portal, FLAG passes an anonymous card to Talent Sourcing, NO politely declines.",
          },
        ],
        cta: { label: "Become a referrer", to: "/refer" },
      },
      {
        id: "employer",
        label: "I'm hiring",
        summary: "Receive pre-vetted candidates your own employees already vouch for or FLAG.",
        steps: [
          {
            title: "Join the $49 pilot",
            body: "Become a founding partner and get a verified company badge.",
          },
          {
            title: "Your team vouches or FLAGs",
            body: "Employees review candidates they share a background with — 100% compliant with internal HR policy.",
          },
          {
            title: "Get warm candidates",
            body: "AI-vetted, anonymized candidate cards plus a weekly partner report.",
          },
        ],
        cta: { label: "See how it works for Talent Sourcing", to: "/employers" },
      },
    ],
  },
  "pt-BR": {
    eyebrow: "Escolha seu caminho",
    heading: "Quem é você?",
    stepOf: (s, t) => `Passo ${s} de ${t}`,
    back: "Voltar",
    next: "Próximo passo",
    tracks: [
      {
        id: "seeker",
        label: "Estou buscando emprego",
        summary:
          "Receba indicação de um colaborador verificado da sua faculdade ou ex-empresa. Grátis.",
        steps: [
          {
            title: "Envie START (ou Olá)",
            body: `Envie START ou Olá para ${SITE.linqNumberDisplay} no iMessage ou SMS. Sem iPhone? Use a simulação no navegador.`,
          },
          {
            title: "Fale sobre você",
            body: "Responda com seu nome, última faculdade e última empresa — em uma única mensagem.",
          },
          {
            title: "Envie o link da vaga",
            body: "A Vouch lê a vaga, mostra sua aderência (fit) e encontra um colaborador com algo em comum.",
          },
          {
            title: "Responda ASK (ou PEDIR)",
            body: "O colaborador recebe um pedido privado. Você recebe a resposta por mensagem assim que ele responder.",
          },
        ],
        cta: { label: "Testar no navegador", to: "/try" },
      },
      {
        id: "insider",
        label: "Trabalho em uma empresa",
        summary:
          "Ajude pessoas da sua faculdade ou ex-empresa a entrar e fique com 100% do bônus interno.",
        steps: [
          {
            title: "Cadastre-se com e-mail corporativo ou LinkedIn",
            body: "Confirmamos onde você trabalha com 1 código e apagamos seu e-mail corporativo imediatamente.",
          },
          {
            title: "Receba no máximo 1–2 mensagens/mês",
            body: "Cada mensagem traz um resumo anônimo de um candidato compatível (ou envie QUEUE / DEMO quando quiser).",
          },
          {
            title: "Responda YES, FLAG ou NO",
            body: "YES libera o CV para seu portal interno, FLAG encaminha anônimo para Talent Sourcing, NO recusa com educação.",
          },
        ],
        cta: { label: "Quero indicar pessoas", to: "/refer" },
      },
      {
        id: "employer",
        label: "Estou contratando",
        summary:
          "Receba candidatos pré-avaliados por IA que seus próprios colaboradores já recomendam ou sinalizam (FLAG).",
        steps: [
          {
            title: "Entre no piloto de $49",
            body: "Torne-se empresa parceira fundadora com selo verificado no diretório.",
          },
          {
            title: "Sua equipe avalia ou marca FLAG",
            body: "Colaboradores analisam candidatos compatíveis em total conformidade com o compliance de RH.",
          },
          {
            title: "Receba candidatos aquecidos",
            body: "Cartões anônimos pré-avaliados e relatório semanal de indicações.",
          },
        ],
        cta: { label: "Ver como funciona para Talent Sourcing", to: "/employers" },
      },
    ],
  },
  es: {
    eyebrow: "Elige tu camino",
    heading: "¿Cuál es tu perfil?",
    stepOf: (s, t) => `Paso ${s} de ${t}`,
    back: "Atrás",
    next: "Siguiente paso",
    tracks: [
      {
        id: "seeker",
        label: "Estoy buscando empleo",
        summary:
          "Consigue una referencia de un empleado verificado de tu universidad o antigua empresa. Gratis.",
        steps: [
          {
            title: "Envía START (o Hola)",
            body: `Envía START o Hola al ${SITE.linqNumberDisplay} por iMessage o SMS. ¿Sin iPhone? Usa el simulador web.`,
          },
          {
            title: "Cuéntanos sobre ti",
            body: "Responde con tu nombre, última universidad y última empresa — en un solo mensaje.",
          },
          {
            title: "Envía el enlace de la vacante",
            body: "Vouch lee el puesto, calcula tu ajuste y busca un empleado con quien tengas algo en común.",
          },
          {
            title: "Responde ASK (o PEDIR)",
            body: "El empleado recibe una solicitud privada. Te avisamos por mensaje en cuanto responda.",
          },
        ],
        cta: { label: "Probar en el navegador", to: "/try" },
      },
      {
        id: "insider",
        label: "Trabajo en una empresa",
        summary:
          "Ayuda a personas de tu universidad o exempresa a entrar y quédate con el 100% de tu bono interno.",
        steps: [
          {
            title: "Regístrate con tu correo laboral o LinkedIn",
            body: "Verificamos dónde trabajas con 1 código y borramos tu correo laboral de inmediato.",
          },
          {
            title: "Recibe máximo 1–2 mensajes al mes",
            body: "Cada mensaje es un resumen anónimo de un candidato compatible (o envía QUEUE / DEMO cuando quieras).",
          },
          {
            title: "Responde YES, FLAG o NO",
            body: "YES comparte su CV para tu portal interno, FLAG pasa una tarjeta anónima a Talent Sourcing, NO rechaza amablemente.",
          },
        ],
        cta: { label: "Convertirme en referente", to: "/refer" },
      },
      {
        id: "employer",
        label: "Estoy contratando",
        summary:
          "Recibe candidatos preevaluados por IA que tus propios empleados ya respaldan o marcan con FLAG.",
        steps: [
          {
            title: "Únete al piloto de $49",
            body: "Conviértete en socio fundador y obtén la insignia de empresa verificada.",
          },
          {
            title: "Tu equipo respalda o marca FLAG",
            body: "Tus empleados revisan candidatos afines cumpliendo al 100% con políticas internas de RR. HH.",
          },
          {
            title: "Recibe candidatos cálidos",
            body: "Tarjetas anónimas preevaluadas y un reporte semanal para tu equipo.",
          },
        ],
        cta: { label: "Ver cómo funciona para Talent Sourcing", to: "/employers" },
      },
    ],
  },
};

export function getWalkthroughContent(locale: Locale): WalkthroughUiCopy {
  return WALKTHROUGH_BY_LOCALE[locale] ?? WALKTHROUGH_BY_LOCALE.en;
}

/* ---------- Home Hero Demo Phone + Problem Stats + Trust Promises + ScanToText ---------- */

const HOME_DEMO_TURNS: Record<Locale, Turn[]> = {
  en: [
    { from: "seeker", text: "https://careers.acme.com/jobs/123" },
    {
      from: "vouch",
      text: "Product Designer at Acme.\nYour estimated fit: 82%\n\nWe found a verified Acme employee who also studied at LUMS. Reply ASK to request a referral.",
    },
    { from: "seeker", text: "ASK" },
    { from: "vouch", text: "Great news! 🎉 Your Acme connection has agreed to refer you." },
  ],
  "pt-BR": [
    { from: "seeker", text: "https://careers.acme.com/jobs/123" },
    {
      from: "vouch",
      text: "Product Designer na Acme.\nAderência estimada: 82%\n\nEncontramos um colaborador verificado da Acme que também estudou na USP. Responda ASK para pedir indicação.",
    },
    { from: "seeker", text: "ASK" },
    { from: "vouch", text: "Ótima notícia! 🎉 Sua conexão na Acme aceitou indicar você." },
  ],
  es: [
    { from: "seeker", text: "https://careers.acme.com/jobs/123" },
    {
      from: "vouch",
      text: "Product Designer en Acme.\nAjuste estimado: 82%\n\nEncontramos un empleado verificado en Acme que también estudió en tu universidad. Responde ASK para pedir referencia.",
    },
    { from: "seeker", text: "ASK" },
    { from: "vouch", text: "¡Excelente noticia! 🎉 Tu conexión en Acme aceptó referirte." },
  ],
};

export function getHomeDemoTurns(locale: Locale): Turn[] {
  return HOME_DEMO_TURNS[locale] ?? HOME_DEMO_TURNS.en;
}

const PROBLEM_STATS_BY_LOCALE: Record<Locale, { value: string; label: string }[]> = {
  en: [
    { value: "75–80%", label: "of resumes are filtered out before a person ever sees them" },
    { value: "<5%", label: "of cold LinkedIn messages get a reply" },
    { value: "30–40%", label: "of hires come from referrals — only 7% of applicants" },
  ],
  "pt-BR": [
    { value: "75–80%", label: "dos currículos são filtrados antes que uma pessoa chegue a vê-los" },
    { value: "<5%", label: "das mensagens frias no LinkedIn recebem resposta" },
    { value: "30–40%", label: "das contratações vêm de indicações — apenas 7% dos candidatos" },
  ],
  es: [
    { value: "75–80%", label: "de los currículums se filtran antes de que una persona los vea" },
    { value: "<5%", label: "de los mensajes fríos en LinkedIn reciben respuesta" },
    {
      value: "30–40%",
      label: "de las contrataciones vienen de referencias — solo 7% de postulantes",
    },
  ],
};

export function getProblemStats(locale: Locale): { value: string; label: string }[] {
  return PROBLEM_STATS_BY_LOCALE[locale] ?? PROBLEM_STATS_BY_LOCALE.en;
}

const TRUST_PROMISES_BY_LOCALE: Record<Locale, { title: string; body: string }[]> = {
  en: [
    {
      title: "Strictly free",
      body: "No referral fees, no bounties, no cuts. Vouch never pays referrers. If anyone asks you for money, text REPORT.",
    },
    {
      title: "Verified insiders",
      body: "Every referrer confirms their work email (deleted right after 1 code) or passes LinkedIn verification before getting a single request.",
    },
    {
      title: "Consent-first privacy",
      body: "Referrers see a short anonymous summary first. Your CV and contact details are shared only after they reply YES.",
    },
  ],
  "pt-BR": [
    {
      title: "Sempre gratuito",
      body: "Sem taxas, sem comissões. A Vouch nunca paga por indicações. Se alguém pedir dinheiro, envie REPORT.",
    },
    {
      title: "Colaboradores verificados",
      body: "Todo colaborador confirma o e-mail corporativo (apagado logo após 1 código) ou passa por verificação no LinkedIn antes de receber pedidos.",
    },
    {
      title: "Privacidade com consentimento",
      body: "Quem indica vê primeiro um resumo anônimo. Seu CV e contatos só são compartilhados após uma resposta YES.",
    },
  ],
  es: [
    {
      title: "Siempre gratis",
      body: "Sin tarifas ni comisiones. Vouch nunca paga por referencias. Si alguien te pide dinero, envía REPORT.",
    },
    {
      title: "Empleados verificados",
      body: "Cada referente confirma su correo laboral (borrado tras 1 código) o pasa revisión de LinkedIn antes de recibir solicitudes.",
    },
    {
      title: "Privacidad con consentimiento",
      body: "Primero solo ven un resumen anónimo. Tu CV y contacto se comparten únicamente si responden YES.",
    },
  ],
};

export function getTrustPromises(locale: Locale): { title: string; body: string }[] {
  return TRUST_PROMISES_BY_LOCALE[locale] ?? TRUST_PROMISES_BY_LOCALE.en;
}

export type ScanToTextCopy = {
  title: string;
  bodyPrefix: string;
  bodySuffix: string;
};

const SCAN_TO_TEXT_BY_LOCALE: Record<Locale, ScanToTextCopy> = {
  en: {
    title: "On a computer? Scan to text",
    bodyPrefix: "Point your phone camera here. Messages opens with START ready to send to",
    bodySuffix: ".",
  },
  "pt-BR": {
    title: "No computador? Escaneie para enviar mensagem",
    bodyPrefix: "Aponte a câmera do celular aqui. O Mensagens abre com START pronto para enviar a",
    bodySuffix: ".",
  },
  es: {
    title: "¿En tu computadora? Escanea para escribir",
    bodyPrefix:
      "Apunta la cámara de tu teléfono aquí. Mensajes se abre con START listo para enviar a",
    bodySuffix: ".",
  },
};

export function getScanToTextCopy(locale: Locale): ScanToTextCopy {
  return SCAN_TO_TEXT_BY_LOCALE[locale] ?? SCAN_TO_TEXT_BY_LOCALE.en;
}

/* ---------- Live Activity Strip & Feedback Widget ---------- */

export type LiveActivityCopy = {
  badge: string;
  heading: string;
  privacyNote: string;
  uniqueVisitors: string;
  verifiedInsiders: string;
  seekersOnboarded: string;
  referralRequests: string;
  visitorsFrom: (count: number) => string;
};

const LIVE_ACTIVITY_BY_LOCALE: Record<Locale, LiveActivityCopy> = {
  en: {
    badge: "Live on Vouch",
    heading: "Real people using Vouch",
    privacyNote: "Live counts from real users — zero personal data stored.",
    uniqueVisitors: "Unique visitors",
    verifiedInsiders: "Verified insiders",
    seekersOnboarded: "Seekers onboarded",
    referralRequests: "Referral requests",
    visitorsFrom: (n) => `Visitors from ${n} ${n === 1 ? "country" : "countries"}:`,
  },
  "pt-BR": {
    badge: "Ao vivo na Vouch",
    heading: "Pessoas reais usando a Vouch",
    privacyNote: "Contagem real ao vivo — nenhum dado pessoal armazenado.",
    uniqueVisitors: "Visitantes únicos",
    verifiedInsiders: "Colaboradores verificados",
    seekersOnboarded: "Candidatos ativos",
    referralRequests: "Pedidos de indicação",
    visitorsFrom: (n) => `Visitantes de ${n} ${n === 1 ? "país" : "países"}:`,
  },
  es: {
    badge: "En vivo en Vouch",
    heading: "Personas reales usando Vouch",
    privacyNote: "Conteos reales en vivo — cero datos personales guardados.",
    uniqueVisitors: "Visitantes únicos",
    verifiedInsiders: "Empleados verificados",
    seekersOnboarded: "Candidatos activos",
    referralRequests: "Solicitudes de referencia",
    visitorsFrom: (n) => `Visitantes de ${n} ${n === 1 ? "país" : "países"}:`,
  },
};

export function getLiveActivityCopy(locale: Locale): LiveActivityCopy {
  return LIVE_ACTIVITY_BY_LOCALE[locale] ?? LIVE_ACTIVITY_BY_LOCALE.en;
}

export type FeedbackWidgetCopy = {
  trigger: string;
  title: string;
  subtitle: string;
  closeAria: string;
  roleLabel: string;
  roles: { seeker: string; referrer: string; recruiter: string; visitor: string };
  ratingLabel: string;
  optional: string;
  noteLabel: string;
  placeholder: string;
  submit: string;
  sending: string;
  tooShort: string;
  thanksTitle: string;
  thanksBody: string;
  sendAnother: string;
};

const FEEDBACK_WIDGET_BY_LOCALE: Record<Locale, FeedbackWidgetCopy> = {
  en: {
    trigger: "Share feedback",
    title: "Share feedback",
    subtitle: "Tell us what worked or felt confusing — our team reads every note.",
    closeAria: "Close feedback form",
    roleLabel: "I am a",
    roles: {
      seeker: "Job seeker",
      referrer: "Referrer",
      recruiter: "Employer",
      visitor: "Visitor",
    },
    ratingLabel: "Experience",
    optional: "(optional)",
    noteLabel: "Your note",
    placeholder: "What did you like, or what should we fix next?",
    submit: "Send feedback",
    sending: "Sending…",
    tooShort: "Please write at least a few words of feedback.",
    thanksTitle: "Thanks for your feedback!",
    thanksBody: "Your note has been saved and helps us improve Vouch.",
    sendAnother: "Send another note",
  },
  "pt-BR": {
    trigger: "Enviar feedback",
    title: "Enviar feedback",
    subtitle: "Conte o que funcionou ou ficou confuso — nossa equipe lê todas as mensagens.",
    closeAria: "Fechar formulário de feedback",
    roleLabel: "Eu sou",
    roles: {
      seeker: "Candidato",
      referrer: "Colaborador",
      recruiter: "Empresa / RH",
      visitor: "Visitante",
    },
    ratingLabel: "Experiência",
    optional: "(opcional)",
    noteLabel: "Sua mensagem",
    placeholder: "Do que você gostou ou o que devemos melhorar agora?",
    submit: "Enviar feedback",
    sending: "Enviando…",
    tooShort: "Escreva pelo menos algumas palavras no seu feedback.",
    thanksTitle: "Obrigado pelo feedback!",
    thanksBody: "Sua mensagem foi salva e nos ajuda a melhorar a Vouch.",
    sendAnother: "Enviar outra mensagem",
  },
  es: {
    trigger: "Enviar comentarios",
    title: "Enviar comentarios",
    subtitle: "Cuéntanos qué funcionó o resultó confuso — leemos cada mensaje.",
    closeAria: "Cerrar formulario de comentarios",
    roleLabel: "Soy",
    roles: {
      seeker: "Candidato",
      referrer: "Empleado",
      recruiter: "Empresa / RR. HH.",
      visitor: "Visitante",
    },
    ratingLabel: "Experiencia",
    optional: "(opcional)",
    noteLabel: "Tu nota",
    placeholder: "¿Qué te gustó o qué deberíamos mejorar?",
    submit: "Enviar comentarios",
    sending: "Enviando…",
    tooShort: "Escribe al menos unas palabras de comentario.",
    thanksTitle: "¡Gracias por tus comentarios!",
    thanksBody: "Tu nota se guardó y nos ayuda a mejorar Vouch.",
    sendAnother: "Enviar otra nota",
  },
};

export function getFeedbackWidgetCopy(locale: Locale): FeedbackWidgetCopy {
  return FEEDBACK_WIDGET_BY_LOCALE[locale] ?? FEEDBACK_WIDGET_BY_LOCALE.en;
}

/* ---------- FAQ Translations (Basics, Referrers, Seekers, Pricing) ---------- */

const FAQ_BY_LOCALE: Record<Exclude<Locale, "en">, FaqGroup[]> = {
  "pt-BR": [
    {
      id: "basics",
      title: "O básico",
      items: [
        {
          q: "O que é a Vouch?",
          a: "A Vouch consegue indicações de emprego por mensagem. Você envia o link da vaga e encontramos um colaborador verificado da sua faculdade ou ex-empresa. Ele responde YES, FLAG ou NO.",
        },
        {
          q: "Preciso baixar um aplicativo ou criar conta?",
          a: `Não. Tudo acontece nas suas mensagens normais. Envie START (ou Olá) para ${SITE.linqNumberDisplay} para começar.`,
        },
        {
          q: "Não tenho iPhone ou número dos EUA. Posso testar?",
          a: "Sim! Clique em Testar agora no menu para viver exatamente a mesma conversa no navegador, inclusive com envio de CV em PDF.",
        },
        {
          q: "Como paro as mensagens ou apago meus dados?",
          a: "Envie STOP (ou PARAR) para pausar mensagens, ou DELETE (APAGAR) para excluir permanentemente seu perfil, cadastro e conversas.",
        },
      ],
    },
    {
      id: "referrers",
      title: "Para colaboradores que indicam",
      items: [
        {
          q: "Por que pedem e-mail corporativo — e posso entrar sem ele?",
          a: "O e-mail corporativo confirma seu domínio com 1 código de 6 dígitos e é apagado imediatamente — nunca armazenamos nem enviamos e-mails para seu trabalho. Prefere não usar? Escolha LinkedIn na página Para colaboradores.",
        },
        {
          q: "Minha empresa ou TI será contatada?",
          a: "Não. A Vouch nunca contata sua empresa, gestor ou TI. Se você responder YES, você mesmo faz a indicação pelo portal oficial da sua empresa.",
        },
        {
          q: "O que os candidatos veem sobre mim?",
          a: "Apenas que há um colaborador verificado na sua empresa. Eles nunca veem seu e-mail corporativo ou perfil do LinkedIn.",
        },
        {
          q: "Quantos pedidos vou receber?",
          a: "No máximo 1 ou 2 por mês. Você escolhe o limite no cadastro e cada pedido exige apenas uma resposta: YES, FLAG ou NO.",
        },
        {
          q: "Fico com o bônus de indicação da minha empresa?",
          a: "100% seu! A Vouch nunca cobra nem fica com nenhuma parte do bônus interno oferecido pela sua empresa.",
        },
      ],
    },
    {
      id: "seekers",
      title: "Para quem busca emprego",
      items: [
        {
          q: "O que o colaborador vê sobre mim?",
          a: "Primeiro apenas um resumo curto: seu primeiro nome, o vínculo em comum e sua aderência à vaga. Seu CV e contatos só são compartilhados se ele responder YES.",
        },
        {
          q: "E se ainda não houver ninguém daquela empresa na Vouch?",
          a: "Avisamos na hora, geramos seu Relatório de Fit / Cartão Compartilhável e colocamos você na fila para avisar assim que um colaborador entrar.",
        },
        {
          q: "Alguém pediu dinheiro por uma indicação. O que faço?",
          a: "Nunca pague. Envie REPORT na conversa e bloquearemos a conta para investigação.",
        },
      ],
    },
    {
      id: "pricing",
      title: "Preços",
      items: [
        {
          q: "É realmente grátis?",
          a: "Sim. Candidatos nunca pagam por indicações e colaboradores nunca são pagos pela Vouch. Empresas financiam a plataforma a partir do Piloto Founding Partner ($49).",
        },
        {
          q: "O plano Pro aumenta minhas chances de indicação?",
          a: "Não. O Pro é apenas coaching de IA para CV. O pareamento e as indicações funcionam igualmente para todos.",
        },
      ],
    },
  ],
  es: [
    {
      id: "basics",
      title: "Lo básico",
      items: [
        {
          q: "¿Qué es Vouch?",
          a: "Vouch te consigue una referencia laboral por mensaje. Envías el enlace de la vacante y buscamos a un empleado verificado de tu universidad o antigua empresa. Responden YES, FLAG o NO.",
        },
        {
          q: "¿Necesito descargar una app o crear una cuenta?",
          a: `No. Todo ocurre en tus mensajes normales. Envía START (o Hola) al ${SITE.linqNumberDisplay} para empezar.`,
        },
        {
          q: "No tengo iPhone ni número de EE. UU. ¿Puedo probarlo?",
          a: "¡Sí! Abre Pruébalo en el menú para vivir exactamente la misma conversación en tu navegador, incluyendo revisión de CV en PDF.",
        },
        {
          q: "¿Cómo detengo los mensajes o borro mis datos?",
          a: "Envía STOP (o PARAR) para pausar mensajes, o DELETE (BORRAR) para eliminar permanentemente tu perfil, registro y conversaciones.",
        },
      ],
    },
    {
      id: "referrers",
      title: "Para empleados que refieren",
      items: [
        {
          q: "¿Por qué piden correo laboral — y puedo registrarme sin él?",
          a: "El correo laboral confirma tu empresa con un código de 6 dígitos y se borra al instante — nunca lo guardamos ni escribimos a tu buzón laboral. ¿Prefieres no usarlo? Elige LinkedIn en Para empleados.",
        },
        {
          q: "¿Contactarán a mi empresa o al equipo de TI?",
          a: "No. Vouch nunca contacta a tu empresa, gerente o TI. Si respondes YES, tú mismo registras al candidato en el portal oficial de tu empresa.",
        },
        {
          q: "¿Qué ven los candidatos sobre mí?",
          a: "Solo que hay un empleado verificado en tu empresa. Nunca ven tu correo laboral ni tu perfil de LinkedIn.",
        },
        {
          q: "¿Cuántas solicitudes recibiré?",
          a: "Máximo 1 o 2 al mes. Tú eliges el límite al registrarte y cada solicitud se responde con YES, FLAG o NO.",
        },
        {
          q: "¿Me quedo con el bono de referidos de mi empresa?",
          a: "¡100% tuyo! Vouch nunca cobra ni toma porcentaje del bono interno que ofrece tu empleador.",
        },
      ],
    },
    {
      id: "seekers",
      title: "Para quienes buscan empleo",
      items: [
        {
          q: "¿Qué ve el referente sobre mí?",
          a: "Primero solo un resumen anónimo: tu nombre, qué tienen en común y tu ajuste al puesto. Tu CV y datos de contacto solo se comparten si responde YES.",
        },
        {
          q: "¿Qué pasa si todavía no hay nadie de esa empresa en Vouch?",
          a: "Te avisamos al instante, generamos tu Reporte de Ajuste / Tarjeta Compartible y te ponemos en espera por si se une un empleado.",
        },
        {
          q: "Alguien me pidió dinero por una referencia. ¿Qué hago?",
          a: "Nunca pagues. Envía REPORT en el chat y revisaremos la cuenta de inmediato.",
        },
      ],
    },
    {
      id: "pricing",
      title: "Precios",
      items: [
        {
          q: "¿Es realmente gratis?",
          a: "Sí. Quienes buscan empleo nunca pagan por referencias y Vouch nunca paga a referentes. Las empresas financian la plataforma con el Piloto Founding Partner ($49).",
        },
        {
          q: "¿Pro cambia mis probabilidades de referencia?",
          a: "No. Pro es solo coaching de CV con IA. Las conexiones y decisiones de referencia son iguales para todos.",
        },
      ],
    },
  ],
};

export function getLocalizedFaq(locale: Locale, enGroups: FaqGroup[]): FaqGroup[] {
  if (locale === "en") return enGroups;
  return FAQ_BY_LOCALE[locale] ?? enGroups;
}

/* ---------- Localized Pricing Cards ---------- */

const PRICING_BY_LOCALE: Record<Exclude<Locale, "en">, PriceTier[]> = {
  "pt-BR": [
    {
      name: "Gratuito",
      price: "$0",
      cadence: "para sempre",
      buyer: "Candidatos",
      features: [
        "Envie START — sem app, sem conta",
        "Análise de aderência por IA para qualquer link de vaga",
        "Conexão com ex-colegas de faculdade ou empresa verificados",
        "Pedidos de indicação ilimitados",
      ],
      note: "Candidatos nunca pagam por uma indicação.",
    },
    {
      name: "Vouch Pro Fit Pack",
      price: "$5",
      cadence: "pagamento único (em breve)",
      buyer: "Candidatos que querem preparação aprofundada",
      features: [
        "Relatório completo de IA para 5 vagas",
        "Sugestões personalizadas de bullets no CV",
        "Dicas avançadas (TIPS) antes de pedir indicação",
      ],
      note: "Apenas coaching de IA. O Pro nunca altera o pareamento ou a decisão de quem indica.",
    },
    {
      name: "Piloto Founding Partner",
      price: "$49",
      cadence: "piloto único, até 31 mar 2027",
      buyer: "Times internos de Talent Sourcing, startups e RH",
      features: [
        "Seus colaboradores entram como insiders verificados com selo da empresa",
        'Destaque "Founding Partner" no diretório de empresas',
        "Candidatos pré-avaliados por IA e sinalizados (FLAG) pela sua equipe",
        "Relatório semanal: colaboradores, pedidos e respostas YES / FLAG / NO",
      ],
      note: "Menos que uma taxa de consultoria. É assim que a Vouch se sustenta.",
      highlight: true,
    },
  ],
  es: [
    {
      name: "Gratis",
      price: "$0",
      cadence: "siempre",
      buyer: "Candidatos",
      features: [
        "Envía START — sin app, sin cuenta",
        "Análisis de ajuste con IA para cualquier enlace de vacante",
        "Conexión con excompañeros de universidad o empresa verificados",
        "Solicitudes de referencia ilimitadas",
      ],
      note: "Quienes buscan empleo nunca pagan por una presentación.",
    },
    {
      name: "Vouch Pro Fit Pack",
      price: "$5",
      cadence: "pago único (próximamente)",
      buyer: "Candidatos que buscan preparación más profunda",
      features: [
        "Reporte completo de IA para 5 vacantes",
        "Sugerencias personalizadas para mejorar tu CV",
        "Consejos avanzados (TIPS) antes de pedir referencia",
      ],
      note: "Solo coaching de IA. Pro nunca cambia tus conexiones ni la decisión del referente.",
    },
    {
      name: "Piloto Founding Partner",
      price: "$49",
      cadence: "piloto único, hasta 31 mar 2027",
      buyer: "Equipos internos de Talent Sourcing, startups y RR. HH.",
      features: [
        "Tus empleados se unen como referentes verificados con insignia de empresa",
        'Mención "Founding Partner" en el directorio de empresas',
        "Candidatos preevaluados por IA y marcados con FLAG por tu equipo",
        "Reporte semanal: referentes, solicitudes y respuestas YES / FLAG / NO",
      ],
      note: "Menos que una comisión de agencia. Así se financia Vouch.",
      highlight: true,
    },
  ],
};

export function getLocalizedPricing(locale: Locale, enTiers: PriceTier[]): PriceTier[] {
  if (locale === "en") return enTiers;
  return PRICING_BY_LOCALE[locale] ?? enTiers;
}
