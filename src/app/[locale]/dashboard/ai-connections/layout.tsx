import type { Metadata } from 'next'
import { utilityMetadata } from '@/lib/seo'
import { ClientMessages } from '@/i18n/client-messages'

// noindex: persoenlicher Bereich hinter Login.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  return utilityMetadata(locale, 'aiConnections', '/dashboard/ai-connections')
}

export default async function AiConnectionsLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  return (
    <ClientMessages locale={locale} route="/dashboard/ai-connections">
      {children}
    </ClientMessages>
  )
}
