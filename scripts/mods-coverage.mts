/**
 * Mede quantas linhas de mods em português o app reconhece, usando itens raros
 * reais anunciados no trade (br.pathofexile.com devolve os mods em português).
 */
import { join } from 'node:path'
import { buildStatMatchers, matchMods, type TradeStatsData } from '../src/shared/tradeData'

const UA = 'poe2-trade-overlay-cli/0.3 (uso pessoal)'
const league = encodeURIComponent(process.env.LEAGUE ?? 'Conquerors of Wraeclast')
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const stats = (await (await fetch('https://br.pathofexile.com/api/trade2/data/stats', { headers: { 'User-Agent': UA } })).json()) as TradeStatsData
const matchers = buildStatMatchers(stats, ['explicit', 'implicit', 'desecrated', 'fractured'])
void join

let total = 0
let ok = 0
const misses: string[] = []
for (const type of ['Cetro Afivelado', 'Cajado Badalante', 'Anel de Safira', 'Couraça Maraketh']) {
  const r = await fetch(`https://br.pathofexile.com/api/trade2/search/poe2/${league}`, {
    method: 'POST',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: { status: { option: 'online' }, type, filters: { type_filters: { filters: { rarity: { option: 'rare' } } } } }, sort: { price: 'asc' } })
  })
  const s: any = await r.json()
  console.log(type, r.status, s.total, s.error?.message ?? '')
  if (!s.result?.length) continue
  await sleep(2000)
  const f: any = await (await fetch(`https://br.pathofexile.com/api/trade2/fetch/${s.result.slice(0, 10).join(',')}?query=${s.id}`, { headers: { 'User-Agent': UA } })).json()
  for (const x of f.result ?? []) {
    const lines: string[] = [...(x.item.implicitMods ?? []).map((m: string) => `${m} (implícito)`), ...(x.item.explicitMods ?? [])]
    for (const line of lines) {
      total++
      const m = matchMods([line], matchers)
      if (m.length) ok++
      else misses.push(line)
    }
  }
  await sleep(4000)
}
console.log(`reconhecidos ${ok}/${total}`)
console.log('não reconhecidos (amostra):')
for (const l of [...new Set(misses)].slice(0, 40)) console.log('  ', JSON.stringify(l))
