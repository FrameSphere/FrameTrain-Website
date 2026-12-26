import type { Metadata } from 'next'
import { Suspense } from 'react'
import { utilityMetadata } from '@/lib/seo'
import { ClientMessages } from '@/i18n/client-messages'
import StartPage from './PageClient'

// Geführter Weg nach der Registrierung: privat, gehört nicht in den Index.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  return utilityMetadata(locale, 'start', '/start')
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  return (
    <ClientMessages locale={locale} route="/start">
      <Suspense>
        <StartPage />
      </Suspense>
    </ClientMessages>
  )
}
