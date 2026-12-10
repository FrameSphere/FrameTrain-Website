import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { pageAlternates, pageOpenGraph } from '@/lib/seo'
import { ClientMessages } from '@/i18n/client-messages'


export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'Changelog' })
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    alternates: pageAlternates(locale, '/changelog'),
    openGraph: pageOpenGraph({
      locale,
      path: '/changelog',
      title: t('metaTitle'),
      description: t('metaDescription'),
    }),
  }
}

export default async function ChangelogLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  return (
    <ClientMessages locale={locale} route="/changelog">
      {children}
    </ClientMessages>
  )
}
