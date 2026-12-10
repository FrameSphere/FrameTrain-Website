import type { Metadata } from 'next'
import { coachChapterMetadata, CoachChapterJsonLd } from '@/lib/coach-seo'
import { ClientMessages } from '@/i18n/client-messages'

const ID = 'training-verstehen' as const

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  return coachChapterMetadata(locale, ID)
}

export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  return (
    <>
      <CoachChapterJsonLd locale={locale} id={ID} />
      <ClientMessages locale={locale} route="/docs/ai-training-guide/training-verstehen">{children}</ClientMessages>
    </>
  )
}
