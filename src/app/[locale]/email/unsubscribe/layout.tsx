import { ClientMessages } from '@/i18n/client-messages'

// Liefert nur die Texte, die die Client-Komponenten dieser Seite brauchen.
export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  return (
    <ClientMessages locale={locale} route="/email/unsubscribe">
      {children}
    </ClientMessages>
  )
}
