import { maskEmail } from './config'
import type { CallToolResult, ManifestTool } from './types'

// ─── "Was fehlt noch?" fuer Nutzer, die FrameTrain aus einem Chat steuern ────
// Eine Stelle entscheidet, welcher Schritt als naechstes dran ist. system_status
// gibt ihn als normales Ergebnis zurueck (die Abfrage selbst hat ja geklappt);
// andere Werkzeuge melden denselben Text als Fehler, weil sie nichts tun konnten.

export const STATUS_TOOL = 'system_status'

/** Auftrag fuer Claude Code; die ausfuehrliche Fassung steht auf /start (Start.install.stuck.prompt). */
export const INSTALL_REQUEST =
  'Install the latest FrameTrain desktop app from https://github.com/FrameSphere/FrameTrain-Releases/releases/latest on this computer ' +
  'and open it. FrameTrain needs Python 3.10 to 3.13, so install Python first if it is missing. If macOS or Windows blocks the app, ' +
  'ask me before you lift the block, and lift it for FrameTrain only. Explain each step briefly.'

export type SetupStep = 'confirm_email' | 'activate_access' | 'install_app' | 'enable_remote' | 'open_app' | 'ready'

export interface SetupInput {
  email?: string | null
  hasPaid: boolean
  emailVerified: boolean
  /** App war schon mit dem Konto angemeldet, auch ohne Fernzugriff */
  appUsed?: boolean
  /** Anfrage kommt aus Claude: dann Claude Code als Hilfe nennen */
  claude?: boolean
  device: { appVersion: string; lastSeenAt: Date; online: boolean; toolCount: number } | null
}

export function setupStep(s: SetupInput): SetupStep {
  if (!s.hasPaid) return s.emailVerified ? 'activate_access' : 'confirm_email'
  if (!s.device) return s.appUsed ? 'enable_remote' : 'install_app'
  return s.device.online ? 'ready' : 'open_app'
}

function ago(from: Date, now: Date): string {
  const min = Math.max(1, Math.round((now.getTime() - from.getTime()) / 60_000))
  if (min < 60) return `${min} min ago`
  if (min < 60 * 48) return `${Math.round(min / 60)} h ago`
  return `${Math.round(min / 1440)} days ago`
}

export function setupText(s: SetupInput, now = new Date()): string {
  const acc = maskEmail(s.email)
  const account = acc ? `the account ${acc}` : 'the same account'
  switch (setupStep(s)) {
    case 'confirm_email':
      return (
        `FrameTrain is connected, but the email address of ${account} is not confirmed yet. Next step: open the link in the ` +
        'confirmation email from FrameTrain. For a new account that also starts the 14-day trial. A new email can be requested at ' +
        'https://frame-train.com/verify-email/pending.'
      )
    case 'activate_access':
      return (
        `FrameTrain is connected, but ${account} has no active access (the trial has ended or there is no subscription). ` +
        'Next step: activate access at https://frame-train.com/payment. Models and datasets on the computer are kept.'
      )
    case 'install_app':
      // Ohne App geht nichts. In Claude gibt es zwei Wege: selbst laden oder Claude Code machen lassen.
      return (
        "FrameTrain is connected. Training runs in the FrameTrain app on the user's computer, and no app is signed in to this account " +
        'yet, so none of the FrameTrain tools can do anything before that. Tell the user this now, in their language. ' +
        (s.claude
          ? 'Offer both ways and let them choose: ' +
            '(1) Do it themselves: open https://frame-train.com/start on that computer. The page guides through download and installation. ' +
            '(2) Let Claude do it: if you can run commands on their computer (Claude Code), offer to install the app right here and start ' +
            'only after they agree. If you cannot (a normal chat), say so and give them this request to paste into Claude Code: ' +
            `"${INSTALL_REQUEST}" `
          : 'Next step: open https://frame-train.com/start on that computer. The page guides through download and installation. ') +
        `Afterwards, in the app: choose "I already have an account" and sign in with ${account}. The first setup there takes about ` +
        '10 to 30 minutes. If the app is already installed, only this sign-in is missing.'
      )
    case 'enable_remote':
      return (
        'FrameTrain is connected and the app is installed, but remote access is still off. Next step: in the FrameTrain app open ' +
        'Settings > AI Connections and turn on remote access via frame-train.com. Then keep the app open and ask again.'
      )
    case 'open_app':
      return (
        `The FrameTrain app is not reachable right now (last seen ${ago(s.device!.lastSeenAt, now)}). Next step: open FrameTrain on the ` +
        `computer. If it is already open, check that remote access is on (Settings > AI Connections) and that the app is signed in with ${account}.`
      )
    default:
      return (
        `FrameTrain ${s.device!.appVersion} is online and ready. Everything runs on the user's computer. ` +
        'If this status check is the only FrameTrain tool here, the tool list was saved before the app was set up: ' +
        'disconnect FrameTrain once in the connector settings, connect it again and start a new chat.'
      )
  }
}

export function setupResult(s: SetupInput, now = new Date()): CallToolResult {
  const step = setupStep(s)
  return {
    content: [{ type: 'text', text: setupText(s, now) }],
    structuredContent: {
      ready: step === 'ready',
      next_step: step === 'ready' ? null : step,
      app_online: !!s.device?.online,
      app_version: s.device?.appVersion ?? null,
    },
  }
}

/** Statusabfrage; fuer Claude immer gelistet, fuer andere nur, solange noch keine App bekannt ist. */
export const STATUS_TOOL_MANIFEST: ManifestTool = {
  name: STATUS_TOOL,
  title: 'FrameTrain status',
  description:
    'Shows whether FrameTrain is ready to use from this chat and, if not, the one setup step that is missing: confirm the email ' +
    'address, activate access, install the desktop app, or open it with remote access enabled. Works even while the app is closed.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
}
