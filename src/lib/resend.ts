import { Resend } from 'resend'
import { siteUrl } from '@/lib/seo'
import { VIDEOS, youtubeWatchUrl, youtubeThumbnail } from '@/lib/videos'
import { SUPPORT_EMAIL } from '@/lib/support'

// KEIN Fallback-Key: ein hartcodierter Default gäbe es hier zwar nicht,
// aber ohne Key würde Resend erst beim Versand mit einer kryptischen
// Fehlermeldung scheitern. Lieber früh und klar fehlschlagen.
const RESEND_API_KEY = process.env.RESEND_API_KEY
const resend = RESEND_API_KEY ? new Resend(RESEND_API_KEY) : null

// Muss eine auf frame-train.com verifizierte Absenderadresse sein (Resend Domain-Verifizierung).
const EMAIL_FROM = process.env.EMAIL_FROM ?? 'FrameTrain <no-reply@frame-train.com>'

// Antworten auf no-reply landen sonst im Nichts. Wer auf eine FrameTrain-Mail
// antwortet, soll den Support erreichen.
const EMAIL_REPLY_TO = process.env.EMAIL_REPLY_TO ?? SUPPORT_EMAIL

type Locale = 'de' | 'en'

// Install-Tutorial als verlinktes Thumbnail. In E-Mails lässt sich kein Player
// einbetten, deshalb führt der Klick direkt auf YouTube. Der Setup-Link geht so
// gleich in der ERSTEN Mail mit raus – genau die Lücke, an der neue Nutzer sonst
// nach dem Download hängenbleiben.
const installVideoUrl = youtubeWatchUrl(VIDEOS.install)
const installVideoThumb = youtubeThumbnail(VIDEOS.install)

function installVideoBlock(locale: Locale) {
  const heading = locale === 'en' ? 'Already got your account? Install in 2 minutes.' : 'Account bestätigt? In 2 Minuten installiert.'
  const cta = locale === 'en' ? '▶ Watch the install tutorial' : '▶ Installations-Tutorial ansehen'
  const alt = locale === 'en' ? 'How to install FrameTrain – video' : 'FrameTrain installieren – Video'
  return `
        <div style="margin-top: 28px; padding-top: 20px; border-top: 1px solid #eee;">
          <p style="margin: 0 0 12px; font-weight: 600; color: #111;">${heading}</p>
          <a href="${installVideoUrl}" style="text-decoration: none; color: inherit; display: block;">
            <img src="${installVideoThumb}" width="456" alt="${alt}" style="width: 100%; max-width: 456px; border-radius: 10px; display: block; border: 1px solid #eee;" />
            <span style="display: inline-block; margin-top: 10px; color: #3b3ed6; font-weight: 600;">${cta}</span>
          </a>
        </div>`
}

function verificationCopy(locale: Locale, verifyUrl: string, reminder = false) {
  if (reminder) return verificationReminderCopy(locale, verifyUrl)
  if (locale === 'en') {
    return {
      subject: 'Confirm your FrameTrain email address',
      html: `
        <div style="font-family: -apple-system, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #111;">
          <h2 style="margin-bottom: 8px;">Confirm your email address</h2>
          <p>Thanks for signing up for FrameTrain! Please confirm your email address to activate your account.</p>
          <p style="margin: 24px 0;">
            <a href="${verifyUrl}" style="background: #3b3ed6; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; display: inline-block;">
              Confirm email
            </a>
          </p>
          <p style="color: #666; font-size: 13px;">Or copy this link into your browser:<br>${verifyUrl}</p>
          <p style="color: #666; font-size: 13px;">This link expires in 24 hours. If you didn't create a FrameTrain account, you can ignore this email.</p>
          ${installVideoBlock('en')}
        </div>
      `,
      text: `Confirm your FrameTrain email address: ${verifyUrl}\n\nThis link expires in 24 hours. If you didn't create a FrameTrain account, you can ignore this email.\n\nInstall in 2 minutes – watch the tutorial: ${installVideoUrl}`,
    }
  }
  return {
    subject: 'Bestätige deine FrameTrain E-Mail-Adresse',
    html: `
      <div style="font-family: -apple-system, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #111;">
        <h2 style="margin-bottom: 8px;">Bestätige deine E-Mail-Adresse</h2>
        <p>Danke für deine Registrierung bei FrameTrain! Bitte bestätige deine E-Mail-Adresse, um deinen Account zu aktivieren.</p>
        <p style="margin: 24px 0;">
          <a href="${verifyUrl}" style="background: #3b3ed6; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; display: inline-block;">
            E-Mail bestätigen
          </a>
        </p>
        <p style="color: #666; font-size: 13px;">Oder kopiere diesen Link in deinen Browser:<br>${verifyUrl}</p>
        <p style="color: #666; font-size: 13px;">Der Link ist 24 Stunden gültig. Falls du keinen FrameTrain-Account erstellt hast, kannst du diese Mail ignorieren.</p>
        ${installVideoBlock('de')}
      </div>
    `,
    text: `Bestätige deine FrameTrain E-Mail-Adresse: ${verifyUrl}\n\nDer Link ist 24 Stunden gültig. Falls du keinen FrameTrain-Account erstellt hast, kannst du diese Mail ignorieren.\n\nIn 2 Minuten installiert – Tutorial ansehen: ${installVideoUrl}`,
  }
}

// Einmalige Erinnerung, wenn die erste Bestaetigungsmail nach einem Tag noch
// nicht angeklickt wurde (siehe /api/cron/onboarding-emails). Enthaelt einen
// neuen Link, weil der erste dann abgelaufen ist.
function verificationReminderCopy(locale: Locale, verifyUrl: string) {
  const button = (label: string) => `
          <p style="margin: 24px 0;">
            <a href="${verifyUrl}" style="background: #3b3ed6; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; display: inline-block;">
              ${label}
            </a>
          </p>`
  if (locale === 'en') {
    return {
      subject: 'One step left: confirm your FrameTrain email',
      html: `
        <div style="font-family: -apple-system, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #111;">
          <h2 style="margin-bottom: 8px;">Your account is waiting</h2>
          <p>You signed up for FrameTrain but haven't confirmed your email address yet. Your free trial starts as soon as you confirm.</p>
          ${button('Confirm email')}
          <p style="color: #666; font-size: 13px;">Or copy this link into your browser:<br>${verifyUrl}</p>
          <p style="color: #666; font-size: 13px;">This link expires in 24 hours. Questions or trouble signing up? Just reply to this email.</p>
          <p style="color: #666; font-size: 13px;">If you didn't create a FrameTrain account, you can ignore this email. We won't send another reminder.</p>
        </div>
      `,
      text: `Your FrameTrain account is waiting. Confirm your email address to start your free trial: ${verifyUrl}\n\nThis link expires in 24 hours. Questions? Just reply to this email.\n\nIf you didn't create a FrameTrain account, you can ignore this email. We won't send another reminder.`,
    }
  }
  return {
    subject: 'Noch ein Schritt: Bestätige deine FrameTrain-E-Mail',
    html: `
      <div style="font-family: -apple-system, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #111;">
        <h2 style="margin-bottom: 8px;">Dein Konto wartet</h2>
        <p>Du hast dich bei FrameTrain registriert, deine E-Mail-Adresse aber noch nicht bestätigt. Sobald du bestätigst, beginnt deine kostenlose Testphase.</p>
        ${button('E-Mail bestätigen')}
        <p style="color: #666; font-size: 13px;">Oder kopiere diesen Link in deinen Browser:<br>${verifyUrl}</p>
        <p style="color: #666; font-size: 13px;">Der Link ist 24 Stunden gültig. Fragen oder Probleme bei der Anmeldung? Antworte einfach auf diese Mail.</p>
        <p style="color: #666; font-size: 13px;">Falls du keinen FrameTrain-Account erstellt hast, kannst du diese Mail ignorieren. Wir erinnern dich kein weiteres Mal.</p>
      </div>
    `,
    text: `Dein FrameTrain-Konto wartet. Bestätige deine E-Mail-Adresse, damit deine kostenlose Testphase beginnt: ${verifyUrl}\n\nDer Link ist 24 Stunden gültig. Fragen? Antworte einfach auf diese Mail.\n\nFalls du keinen FrameTrain-Account erstellt hast, kannst du diese Mail ignorieren. Wir erinnern dich kein weiteres Mal.`,
  }
}

export async function sendVerificationEmail(to: string, token: string, locale: Locale = 'de', opts: { reminder?: boolean } = {}) {
  if (!resend) {
    console.error('RESEND_API_KEY ist nicht gesetzt – Verifikations-Mail wurde NICHT versendet.')
    return { sent: false as const }
  }

  const verifyUrl = `${siteUrl}/${locale}/verify-email?token=${token}`
  const copy = verificationCopy(locale, verifyUrl, opts.reminder)

  const { error } = await resend.emails.send({
    from: EMAIL_FROM,
    replyTo: EMAIL_REPLY_TO,
    to,
    subject: copy.subject,
    html: copy.html,
    text: copy.text,
  })

  if (error) {
    console.error('Resend: Verifikations-Mail konnte nicht gesendet werden:', error)
    return { sent: false as const }
  }

  return { sent: true as const }
}

/**
 * Download-Link für den Rechner – vom Handy angefordert oder nach dem Verbinden
 * von Claude/ChatGPT, wenn die App noch fehlt.
 * Geht ausschließlich an die Adresse des angemeldeten Kontos, siehe
 * /api/download-link und /api/oauth/authorize.
 */
function downloadLinkCopy(locale: Locale, downloadUrl: string, assistant: string | null) {
  // Gleiche Mail, zwei Anlässe: vom Handy geschickt oder gerade Claude/ChatGPT verbunden
  const en = locale === 'en'
  const subject = assistant
    ? en ? `${assistant} is connected. Now get the FrameTrain app` : `${assistant} ist verbunden. Jetzt fehlt nur die FrameTrain-App`
    : en ? 'Your FrameTrain download for your computer' : 'Dein FrameTrain-Download für den Rechner'
  const title = assistant
    ? en ? `${assistant} is connected. One step left` : `${assistant} ist verbunden. Ein Schritt fehlt noch`
    : en ? 'Continue on your computer' : 'Am Rechner weitermachen'
  const intro = assistant
    ? en
      ? 'Your models train in the FrameTrain app on your computer. Open this link there and we will walk you through every step.'
      : 'Deine Modelle trainieren in der FrameTrain-App auf deinem Computer. Öffne diesen Link dort, dann führen wir dich durch jeden Schritt.'
    : en
      ? 'You sent yourself this link from your phone. Open it on the computer you want to train on – the right installer is picked automatically.'
      : 'Du hast dir diesen Link vom Handy geschickt. Öffne ihn an dem Rechner, auf dem du trainieren willst – der passende Installer wird automatisch vorgewählt.'
  const label = assistant ? (en ? 'Get the app' : 'App holen') : en ? 'Open the download page' : 'Zur Download-Seite'
  const button = (label: string) => `
          <p style="margin: 24px 0;">
            <a href="${downloadUrl}" style="background: #3b3ed6; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; display: inline-block;">
              ${label}
            </a>
          </p>`
  if (locale === 'en') {
    return {
      subject,
      html: `
        <div style="font-family: -apple-system, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #111;">
          <h2 style="margin-bottom: 8px;">${title}</h2>
          <p>${intro}</p>
          ${button(label)}
          <p style="color: #666; font-size: 13px;">Requirements: macOS with Apple Silicon (M1–M4), Windows 10/11 or Linux, plus Python 3.10 to 3.13.</p>
          <p style="color: #666; font-size: 13px;">Or copy this link:<br>${downloadUrl}</p>
          ${installVideoBlock('en')}
        </div>
      `,
      text: `${title}\n\n${intro}\n\n${downloadUrl}\n\nRequirements: macOS with Apple Silicon (M1–M4), Windows 10/11 or Linux, plus Python 3.10 to 3.13.\n\nInstall tutorial: ${installVideoUrl}`,
    }
  }
  return {
    subject,
    html: `
      <div style="font-family: -apple-system, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #111;">
        <h2 style="margin-bottom: 8px;">${title}</h2>
        <p>${intro}</p>
        ${button(label)}
        <p style="color: #666; font-size: 13px;">Voraussetzungen: macOS mit Apple Silicon (M1–M4), Windows 10/11 oder Linux, dazu Python 3.10 bis 3.13.</p>
        <p style="color: #666; font-size: 13px;">Oder kopiere diesen Link:<br>${downloadUrl}</p>
        ${installVideoBlock('de')}
      </div>
    `,
    text: `${title}\n\n${intro}\n\n${downloadUrl}\n\nVoraussetzungen: macOS mit Apple Silicon (M1–M4), Windows 10/11 oder Linux, dazu Python 3.10 bis 3.13.\n\nInstallations-Tutorial: ${installVideoUrl}`,
  }
}

export async function sendDownloadLinkEmail(to: string, locale: Locale = 'de', assistant: string | null = null) {
  if (!resend) {
    console.error('RESEND_API_KEY ist nicht gesetzt – Download-Link-Mail wurde NICHT versendet.')
    return { sent: false as const }
  }
  const downloadUrl = `${siteUrl}/${locale}/start?utm_source=email&utm_medium=${assistant ? 'assistant_connect' : 'download_link'}`
  const copy = downloadLinkCopy(locale, downloadUrl, assistant)
  const { error } = await resend.emails.send({ from: EMAIL_FROM, replyTo: EMAIL_REPLY_TO, to, subject: copy.subject, html: copy.html, text: copy.text })
  if (error) {
    console.error('Resend: Download-Link-Mail konnte nicht gesendet werden:', error)
    return { sent: false as const }
  }
  return { sent: true as const }
}

/** Generischer Versand für Mails mit eigenem Inhalt (z. B. Onboarding-Serie). */
export async function sendEmail(mail: { to: string; subject: string; html: string; text: string; headers?: Record<string, string> }) {
  if (!resend) {
    console.error('RESEND_API_KEY ist nicht gesetzt – Mail wurde NICHT versendet:', mail.subject)
    return { sent: false as const }
  }
  const { error } = await resend.emails.send({ from: EMAIL_FROM, replyTo: EMAIL_REPLY_TO, ...mail })
  if (error) {
    console.error('Resend: Mail konnte nicht gesendet werden:', mail.subject, error)
    return { sent: false as const }
  }
  return { sent: true as const }
}
