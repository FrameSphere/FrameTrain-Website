import { ClientMessages } from '@/i18n/client-messages'
import DashboardPage from './PageClient'

// Server-Hülle: Die Seite selbst ist eine Client-Komponente. Der Provider steht hier
// statt im Layout, weil das Layout von /dashboard auch alle Unterseiten umschließt.
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  return (
    <ClientMessages locale={locale} route="/dashboard">
      <DashboardPage />
    </ClientMessages>
  )
}
