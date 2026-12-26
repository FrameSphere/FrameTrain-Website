import { NextResponse } from 'next/server'
import { fetchMaintenance } from '@/lib/maintenance'

export const dynamic = 'force-dynamic'

// GET /api/maintenance – öffentlich, für den Wartungsbanner.
// Vercels CDN hält die Antwort 30 s, damit nicht jeder Besucher den Manager abfragt.
export async function GET() {
  const state = await fetchMaintenance()
  // Unbekannt ist nicht "keine Wartung": Offene Seiten behalten so ihren Stand.
  if (!state) {
    return NextResponse.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
  return NextResponse.json(state, {
    headers: { 'Cache-Control': 'public, max-age=0, s-maxage=30' },
  })
}
