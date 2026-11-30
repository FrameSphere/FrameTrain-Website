import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { CookieSettingsButton } from '@/components/CookieSettingsButton'
import { FeedbackButton } from '@/components/FeedbackButton'
import { GITHUB_URL, SOCIAL_PROFILES } from '@/lib/channels'

/**
 * Fußzeile im Design-System „Neuron": ruhig, 1px-Linie oben, Mono-Labels
 * als Spaltenköpfe. Dahinter als Hintergrund der große Schriftzug mit der
 * Neuron-Bahn, die beim Hineinscrollen gezeichnet wird.
 *
 * 44px-Tap-Targets auf dem Handy, ab sm ein kompakteres Raster.
 */
const footerLink =
  'inline-flex items-center min-h-[44px] sm:min-h-0 sm:py-[5px] text-[15px] text-ink-muted hover:text-ink transition-colors duration-150 ease-out'

export function Footer() {
  const t = useTranslations('Footer')

  const product = [
    { href: '/download', label: t('download') },
    { href: '/install', label: t('install') },
    { href: '/screenshots', label: t('screenshots') },
    { href: '/#pricing', label: t('pricing') },
    { href: '/changelog', label: t('changelog') },
    { href: '/compare', label: t('compare') },
  ]
  const learn = [
    { href: '/docs/ai-training-guide', label: t('coach') },
    { href: '/guides', label: t('guides') },
    { href: '/docs', label: t('docs') },
    { href: '/docs/mcp', label: t('aiConnections') },
    { href: '/faq', label: t('faq') },
    { href: '/support', label: t('support') },
    { href: '/library', label: t('library') },
    { href: '/about', label: t('about') },
  ]
  const audience = [
    { href: '/best-ai-training-software-mac', label: t('bestMac') },
    { href: '/computer-vision', label: t('computerVision') },
    { href: '/guides/parking-space-detection', label: t('parkingGuide') },
    { href: '/apple-silicon', label: t('mac') },
    { href: '/gdpr', label: t('gdpr') },
    { href: '/compare/unsloth', label: t('vsUnsloth') },
    { href: '/compare/mlx-lora-studio', label: t('vsMlxLoraStudio') },
    { href: '/compare/google-colab', label: t('vsColab') },
    { href: '/compare/create-ml', label: t('vsCreateMl') },
    { href: '/compare/roboflow', label: t('vsRoboflow') },
    { href: '/compare/lobe', label: t('lobeAlternative') },
    { href: '/guides/mlx-vs-pytorch', label: t('mlxVsPytorch') },
  ]
  const legal = [
    { href: '/privacy', label: t('privacy') },
    { href: '/terms', label: t('terms') },
    { href: '/imprint', label: t('imprint') },
    { href: '/cookies', label: t('cookies') },
    { href: '/withdrawal', label: t('withdrawal') },
    { href: '/cancel', label: t('cancel') },
  ]

  return (
    <footer className="ft-footer border-t border-line mt-16">
      {/* Hintergrund: Schriftzug, durch den die Neuron-Bahn aus dem Hero läuft und
          im Output-Knoten endet – die Seite endet wie ein Training. Liegt hinter
          den Links und fängt keine Klicks ab. */}
      <div className="ft-footer-bg" aria-hidden="true">
        <span className="ft-footer-bg__word">FrameTrain</span>
        <svg className="ft-footer-bg__svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
          <path className="ft-footer-bg__arc" pathLength={1} d="M-20 1010 C 220 1010, 360 560, 590 600 S 820 760, 885 640" />
        </svg>
        <span className="ft-footer-bg__node">
          <span className="ft-footer-bg__dot" />
          <span className="ft-footer-bg__status">{t('markStatus')}</span>
        </span>
      </div>

      <div className="ft-container relative z-[1] pt-16 pb-10 md:pb-24">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr_1fr]">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5 text-ink">
              {/* eslint-disable-next-line @next/next/no-img-element -- SVG-Logo */}
              <img src="/brand/frametrain-icon-indigo.svg" alt="" width={30} height={30} className="w-[30px] h-[30px]" />
              <span className="font-semibold text-[16px] tracking-[-0.01em]">FrameTrain</span>
            </Link>
            <p className="mt-4 ft-small max-w-[300px]">{t('taglineNeuron')}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {[{ label: 'GitHub', url: GITHUB_URL }, ...SOCIAL_PROFILES].map((p) => (
                <a
                  key={p.url}
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ft-btn ft-btn--ghost ft-btn--sm"
                >
                  {p.label}
                </a>
              ))}
            </div>
          </div>

          {[
            { heading: t('productHeading'), items: product },
            { heading: t('audienceHeading'), items: audience },
            { heading: t('learnHeading'), items: learn },
            { heading: t('legalHeading'), items: legal },
          ].map((col, i) => (
            <div key={col.heading}>
              <h2 className="ft-label mb-3">{col.heading}</h2>
              <ul>
                {col.items.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={footerLink}>
                      {l.label}
                    </Link>
                  </li>
                ))}
                {i === 2 && (
                  <li>
                    <FeedbackButton label={t('feedback')} className={`${footerLink} text-left`} />
                  </li>
                )}
                {i === 3 && (
                  <li>
                    {/* Widerruf der Analyse-Einwilligung – erscheint nur, wenn ein Tag konfiguriert ist */}
                    <CookieSettingsButton className={`${footerLink} text-left`} />
                  </li>
                )}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-14 pt-6 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3 ft-data text-ink-faint">
          <span>
            {t.rich('copyright', {
              year: new Date().getFullYear(),
              link: (chunks) => (
                <a
                  href="https://frame-sphere.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-ink transition-colors duration-150"
                >
                  {chunks}
                </a>
              ),
            })}
          </span>
          <span>{t('madeIn')}</span>
        </div>
      </div>

    </footer>
  )
}
