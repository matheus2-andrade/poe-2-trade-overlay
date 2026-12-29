import { TradeClient } from '../src/main/trade/client'
import { parseItemText } from '../src/shared/itemText'
import { clean, ptText } from './ptText.mjs'
const Old = (await import('../old/src/main/trade/client' as string)).TradeClient as typeof TradeClient
const oldParse = (await import('../old/src/shared/itemText' as string)).parseItemText as typeof parseItemText
const UA = 'vaalet-cli/0.4 (uso pessoal)', L = 'Conquerors of Wraeclast', H = { 'User-Agent': UA, 'Content-Type': 'application/json' }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const RATES: Record<string, number> = { exalted: 1, divine: 303, chaos: 12, alch: 0.3, regal: 0.4, vaal: 1, annul: 60, mirror: 600000 }
const toEx = (a: number, c: string) => (RATES[c] ? a * RATES[c] : null)
const m = process.argv[2], host = m === 'en' ? 'www' : 'br', api = `https://${host}.pathofexile.com/api/trade2`
async function find(filters: any, stats: any[] = [], extra: any = {}) {
  await sleep(6000)
  const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify({ query: { status: { option: 'securable' }, ...extra, stats: [{ type: 'and', filters: stats }], filters }, sort: { price: 'asc' } }) })).json().catch(() => ({}))
  if (!s.result?.length) { console.log('vazio', s.total, s.error?.message); return { total: 0, items: [] } }
  const g: any = await (await fetch(`${api}/fetch/${s.result.slice(0, 10).join(',')}?query=${s.id}`, { headers: H })).json()
  return { total: s.total, items: (g.result ?? []).filter(Boolean) }
}
const enText = (it: any) => [`Item Class: Tablet`, `Rarity: ${it.rarity}`, ...(it.name ? [it.name] : []), it.typeLine, '--------', `Item Level: ${it.ilvl}`, '--------', ...(it.implicitMods ?? []).flatMap((x: any) => ['{ Implicit Modifier }', clean(x.description)]), '--------', ...(it.explicitMods ?? []).flatMap((x: any) => ['{ Prefix Modifier }', clean(x.description)]), ...(it.corrupted ? ['--------', 'Corrupted'] : [])].join('\n')
const clients = [new Old('.cache', ((u: string, i: any) => fetch(u, i)) as never, () => UA), new TradeClient('.cache', ((u: string, i: any) => fetch(u, i)) as never, () => UA)]
async function price(n: number, text: string) {
  await sleep(11000)
  const item = [oldParse, parseItemText][n](text)!
  if (n === 0 && item.rarity === 'Normal') return 'tabela do poe.ninja'
  let r = await clients[n].search(item, L, toEx)
  for (let i = 0; r.kind === 'wait' && i < 2; i++) { await sleep((r.seconds + 1) * 1000); r = await clients[n].search(item, L, toEx) }
  if (r.kind !== 'listings') return JSON.stringify(r)
  const k = r.compared, c = (v: any) => (v == null ? '-' : (v / 12).toFixed(1))
  return `${c(r.suggested)} caos, min ${c(r.min)} med ${c(r.median)} | ${k?.basis} ${r.total} melhores ${k?.better?.total ?? '='} | não lidos ${k?.unread} | ${k?.features.map((x: any) => `${x.minor ? '~' : ''}${x.label}${/\d/.test(x.label) || x.value === null ? '' : ' ' + x.value}`).join(' / ')}`
}
const USES = 'pseudo.pseudo_number_of_uses_remaining'
const F = (rarity: string, min?: number, max?: number) => ({ type_filters: { filters: { category: { option: 'map.tablet' }, rarity: { option: rarity } } }, ...(min ? { trade_filters: { filters: { price: { min, max, option: 'divine' } } } } : {}) })
if (m === 'usos') {
  for (const type of ['Tábua do Abismo', 'Tábua de Ritual', 'Tábua Irradiada']) for (const [a, b] of [[1, 1], [2, 5], [10, 10]]) { const r = await find(F('normal'), [{ id: USES, value: { min: a, max: b } }], { type }); console.log(type, 'branca, usos', a, b, r.total, r.items.map((x: any) => x.listing.price.amount + ' ' + x.listing.price.currency).join(', ')) }
} else {
  const plan: any = { rara1: ['rare', 0.1, 0.5], rara2: ['rare', 2, 6], magica: ['magic', 0.3, 3], branca: ['normal', 0.1, 1], unica1: ['unique', 0.05, 0.5], unica2: ['unique', 2, 10], en: ['rare', 1, 5] }
  const seen = new Set()
  for (const [a, b] of [[1, 4], [10, 10], [5, 5]]) {
    const [rar, lo, hi] = plan[m]
    const r = await find(F(rar, lo, hi), [{ id: USES, value: { min: a, max: b } }])
    const picks = r.items.filter((x: any) => !seen.has(x.item.name + x.item.baseType) && seen.add(x.item.name + x.item.baseType)).slice(0, 2)
    for (const x of picks) {
      const t = m === 'en' ? enText(x.item) : ptText(x.item)
      console.log(`== ${x.item.name} ${x.item.typeLine} | pedem ${x.listing.price.amount} ${x.listing.price.currency} | ${clean(x.item.implicitMods[0].description).split('\n')[1]}`)
      console.log('  ANTES', await price(0, t)); console.log('  AGORA', await price(1, t))
    }
  }
}
