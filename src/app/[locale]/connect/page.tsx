import type { Metadata } from 'next'
import { Suspense } from 'react'
import { utilityMetadata } from '@/lib/seo'
import { ClientMessages } from '@/i18n/client-messages'
import ConnectPage from './PageClient'

// Browser-Login der Desktop-App bestätigen (docs/desktop-login-contract.md): privat.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  return utilityMetadata(locale, 'connect', '/connect', false)
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  return (
    <ClientMessages locale={locale} route="/connect">
      <Suspense>
        <ConnectPage />
      </Suspense>
    </ClientMessages>
  )
}
