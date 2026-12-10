import type { Metadata } from 'next'
import { utilityMetadata } from '@/lib/seo'
import { ClientMessages } from '@/i18n/client-messages'

// Reine Zwischenseite im Login-Flow: korrektes Canonical + noindex, damit sie
// nicht mit dem Startseiten-Canonical aus dem Root-Layout in den Index läuft.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  return utilityMetadata(locale, 'verifyEmailPending', '/verify-email/pending', false)
}

export default async function VerifyEmailPendingLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  return (
    <ClientMessages locale={locale} route="/verify-email/pending">
      {children}
    </ClientMessages>
  )
}
