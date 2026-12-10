import { ClientMessages } from '@/i18n/client-messages'
import VerifyEmailPage from './PageClient'

// Server-Hülle: Die Seite selbst ist eine Client-Komponente. Der Provider steht hier
// statt im Layout, weil das Layout von /verify-email auch alle Unterseiten umschließt.
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  return (
    <ClientMessages locale={locale} route="/verify-email">
      <VerifyEmailPage />
    </ClientMessages>
  )
}
