import type { Metadata } from 'next'
import { utilityMetadata } from '@/lib/seo'
import { ClientMessages } from '@/i18n/client-messages'

// Die Page ist eine Client-Komponente und kann keine Metadata exportieren –
// ohne dieses Layout erbt sie Titel, Canonical und OpenGraph der Startseite.
// noindex: transaktionale Bestätigungsseite.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  return utilityMetadata(locale, 'paymentSuccess', '/payment/success')
}

export default async function PaymentSuccessLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  return (
    <ClientMessages locale={locale} route="/payment/success">
      {children}
    </ClientMessages>
  )
}
