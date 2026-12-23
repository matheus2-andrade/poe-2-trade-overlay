import { exchangeUrl, EXCHANGE_TYPES, leaguesUrl } from '../src/main/prices/categories'
import { absoluteIcon, conversionFromCore, normalizeExchange, parseLeagues } from '../src/main/prices/normalize'
const h = { headers: { 'User-Agent': 'poe2-trade-overlay-cli/0.1 (uso pessoal)' } }
const get = async (u: string): Promise<any> => (await fetch(u, h)).json()
const league = parseLeagues(await get(leaguesUrl()))[0]
console.log('@@LEAGUE|' + league.name)
const want = ['Runes', 'SoulCores', 'Idols', 'Abyss', 'Verisium', 'Forgemarks']
for (const t of EXCHANGE_TYPES) {
  const body = await get(exchangeUrl(league.id, t))
  const conv = conversionFromCore(body.core, body.lines)!
  const priced = new Map(normalizeExchange(t, body, conv).map((e) => [e.id, e]))
  const items: any[] = body.items ?? []
  await Promise.all([0, 1, 2, 3].map(async (n) => {
    for (let i = n; i < items.length; i += 4) {
      const it = items[i]
      let b = ''
      const url = absoluteIcon(it.image ?? it.icon)
      if (want.includes(t) && url) { const r = await fetch(url, h); if (r.ok) b = Buffer.from(await r.arrayBuffer()).toString('base64') }
      console.log(`@@ICON|${it.name}|${t}|${priced.get(it.id)?.exalted ?? ''}|${b}`)
    }
  }))
}
