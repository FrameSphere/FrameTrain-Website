// ─── Bot-Erkennung für anonyme Zähler ─────────────────────────────────────────
//
// Arbeitet nur mit den HTTP-Headern, die jede Anfrage ohnehin mitbringt
// (User-Agent, Accept-Language). Es wird nichts vom Gerät ausgelesen und
// nichts gespeichert – das Ergebnis fließt nur als Ja/Nein in Tagessummen.
// Ziel ist eine grobe Trennung, keine perfekte Erkennung: getarnte Bots mit
// echtem Browser-UA rutschen durch.

const BOT_UA =
  /bot|crawl|spider|slurp|scrap|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|phantom|puppeteer|playwright|selenium|webdriver|cypress|python|curl|wget|httpclient|okhttp|go-http|java\/|node-fetch|undici|axios|libwww|preview|facebookexternalhit|embedly|whatsapp|telegram|discord|slack|vercel|ptst|bytespider|petalbot|ahrefs|semrush|mj12|dataforseo/i

export function isLikelyBot(userAgent: string | null | undefined, acceptLanguage: string | null | undefined): boolean {
  const ua = (userAgent || '').trim()
  if (!ua || ua.length < 20) return true
  if (BOT_UA.test(ua)) return true
  // Echte Browser schicken immer eine Sprachliste mit.
  if (!(acceptLanguage || '').trim()) return true
  return false
}
