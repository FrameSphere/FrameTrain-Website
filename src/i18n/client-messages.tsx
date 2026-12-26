import type { ReactNode } from 'react'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { getMessages } from 'next-intl/server'

/**
 * Welche Übersetzungen in den Browser geschickt werden.
 *
 * Vorher bekam der Root-Provider den kompletten Katalog (~550 KB pro Seite, auch
 * auf dem Impressum). Google sah dadurch auf allen Seiten zu ~95 % denselben
 * Quelltext. Jetzt gilt:
 *  - Server-Komponenten lesen ihre Texte weiter direkt auf dem Server (kein Payload).
 *  - Der Root-Provider liefert nur GLOBAL_CLIENT_MESSAGES.
 *  - Seiten mit eigenen Client-Komponenten wickeln sich in <ClientMessages route=…>,
 *    das GLOBAL + die Pfade aus ROUTE_CLIENT_MESSAGES liefert.
 *
 * Neue Client-Komponente mit useTranslations('X')? Dann 'X' (oder den genutzten
 * Unterpfad) hier bei allen Routen eintragen, die sie rendern. Fehlt ein Eintrag,
 * zeigt next-intl den Schlüssel statt des Texts und loggt MISSING_MESSAGE.
 */

/** Client-Komponenten auf jeder Seite: Header (Island + Changelog-Modal), Footer, Cookie-Banner, Feedback, Support-Chat, Wartungsbanner. */
export const GLOBAL_CLIENT_MESSAGES = [
  'Island',
  'ChangelogModal',
  'Footer',
  'Consent',
  'Feedback',
  'SupportChat',
  'Maintenance',
]

// Coach: Die Hub-Suche und die Kapitel-Sidebar brauchen von jedem Kapitel nur
// Titel, Abschnittsnamen und Untertitel – nicht den ganzen Inhalt (~16 KB je Kapitel).
const COACH_CHAPTER_KEYS = [
  'mlGrundlagen',
  'trainingVerstehen',
  'trainingsverlauf',
  'diagnose',
  'hyperparameter',
  'fineTuning',
  'datasetMastery',
  'fortgeschrittene',
]
const COACH_SKELETON = COACH_CHAPTER_KEYS.flatMap((k) => [
  `AICoach.chapters.${k}.title`,
  `AICoach.chapters.${k}.items`,
  // Untertitel für die Hub-Suche: content.<abschnitt>.subtitle
  `AICoach.chapters.${k}.content.*.subtitle`,
])
const coachChapter = (key: string) => [
  ...COACH_SKELETON,
  'AICoach.sidebar',
  'AICoach.nav',
  'AICoach.charts',
  'AICoach.finalCta',
  `AICoach.chapters.${key}`,
  'Docs.coachSidebar',
]

export const ROUTE_CLIENT_MESSAGES: Record<string, string[]> = {
  '/': ['VideoEmbed'],
  '/cancel': ['Declaration'],
  '/withdrawal': ['Declaration'],
  '/changelog': ['Changelog'],
  '/dashboard': ['Auth', 'BusinessTeam', 'Dashboard'],
  '/dashboard/ai-connections': ['AiConnections'],
  '/docs': ['AppDocSearch', 'Docs'],
  '/docs/mcp': ['AiConnections'],
  '/docs/ai-training-guide': [...COACH_SKELETON, 'AICoach.hub', 'DocSearch'],
  '/docs/ai-training-guide/ml-grundlagen': coachChapter('mlGrundlagen'),
  '/docs/ai-training-guide/training-verstehen': coachChapter('trainingVerstehen'),
  '/docs/ai-training-guide/trainingsverlauf': coachChapter('trainingsverlauf'),
  '/docs/ai-training-guide/diagnose': coachChapter('diagnose'),
  '/docs/ai-training-guide/hyperparameter': coachChapter('hyperparameter'),
  '/docs/ai-training-guide/fine-tuning': coachChapter('fineTuning'),
  '/docs/ai-training-guide/dataset-mastery': coachChapter('datasetMastery'),
  '/docs/ai-training-guide/fortgeschrittene': coachChapter('fortgeschrittene'),
  '/download': ['Download', 'Install', 'VideoEmbed'],
  '/install': ['Install'],
  '/email/unsubscribe': ['Unsubscribe'],
  '/faq': ['FAQ', 'VideoEmbed'],
  '/library': ['Library'],
  '/login': ['Auth'],
  '/register': ['Auth'],
  '/verify-email': ['Auth'],
  '/verify-email/pending': ['Auth'],
  '/payment': ['Checkout', 'Payment'],
  '/payment/cancel': ['Payment'],
  '/payment/success': ['Payment'],
  '/redeem': ['Checkout', 'Payment'],
  '/sso-welcome': ['SsoWelcome'],
  '/start': ['Start'],
  '/connect': ['Connect'],
}

type Msgs = Record<string, unknown>

/** Kopiert einen Punkt-Pfad (mit `*` als Platzhalter für eine Ebene) von src nach dst. */
function copyPath(src: unknown, dst: Msgs, parts: string[]) {
  if (src === null || typeof src !== 'object') return
  const [head, ...rest] = parts
  const keys = head === '*' ? Object.keys(src as Msgs) : [head]
  for (const k of keys) {
    const value = (src as Msgs)[k]
    if (value === undefined) continue
    if (rest.length === 0) {
      dst[k] = value
      continue
    }
    if (value === null || typeof value !== 'object' || Array.isArray(value)) continue
    const child = (dst[k] ??= {}) as Msgs
    copyPath(value, child, rest)
  }
}

export function pickMessages(all: AbstractIntlMessages, paths: string[]): AbstractIntlMessages {
  const out: Msgs = {}
  for (const p of paths) copyPath(all, out, p.split('.'))
  return out as AbstractIntlMessages
}

export async function globalClientMessages(locale: string) {
  return pickMessages(await getMessages({ locale }), GLOBAL_CLIENT_MESSAGES)
}

/** Server-Komponente: stellt den Client-Komponenten einer Route genau ihre Texte bereit. */
export async function ClientMessages({
  locale,
  route,
  children,
}: {
  locale: string
  route: keyof typeof ROUTE_CLIENT_MESSAGES
  children: ReactNode
}) {
  const all = await getMessages({ locale })
  const messages = pickMessages(all, [...GLOBAL_CLIENT_MESSAGES, ...ROUTE_CLIENT_MESSAGES[route]])
  return <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>
}
