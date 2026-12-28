import { TradeClient } from '../src/main/trade/client'
import { parseItemText } from '../src/shared/itemText'
import * as F from '../test/fixtures/itens-en'
import { ptText } from './ptText.mjs'
const Old = (await import('../old/src/main/trade/client' as string)).TradeClient as typeof TradeClient
const oldParse = (await import('../old/src/shared/itemText' as string)).parseItemText as typeof parseItemText
const UA = 'vaalet-cli/0.4 (uso pessoal)', L = 'Conquerors of Wraeclast', api = 'https://br.pathofexile.com/api/trade2'
const H = { 'User-Agent': UA, 'Content-Type': 'application/json' }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const RATES: Record<string, number> = { exalted: 1, divine: 303, chaos: 12, alch: 0.3, regal: 0.4, vaal: 1, annul: 60, mirror: 600000 }
const toEx = (a: number, c: string) => (RATES[c] ? a * RATES[c] : null)
let policy = ''
const f = async (u: string, i?: RequestInit) => { const r = await fetch(u, i); if (u.includes('/search/')) policy = r.headers.get('x-rate-limit-ip') ?? policy; return r }
const d = (v: number | null | undefined) => (v == null ? '-' : `${(v / 303).toFixed(2)}d`)
async function price(C: typeof TradeClient, text: string, parse = parseItemText) {
  const c = new C('.cache', f as never, () => UA)
  await sleep(14000)
  const item = parse(text)!
  let r = await c.search(item, L, toEx)
  for (let i = 0; r.kind === 'wait' && i < 3; i++) { await sleep((r.seconds + 1) * 1000); r = await c.search(item, L, toEx) }
  if (r.kind !== 'listings') return JSON.stringify(r)
  const k = r.compared!
  return `${d(r.suggested)} min ${d(r.min)} med ${d(r.median)} | ${k.basis} ${r.total} | melhores ${k.better?.total ?? '='} ${d(k.better?.min)} | não lidos ${k.unread} | ${k.features.map((x: any) => `${x.addon ? '+' : x.minor ? '~' : ''}${x.label}${/\d/.test(x.label) || x.value === null ? '' : ' ' + Math.round(x.value)}`).join(' / ')}`
}
const m = process.argv[2]
if (m === 'amigo') for (const [n, t] of Object.entries(F)) { console.log('==', n); console.log('  ANTES', await price(Old, t, oldParse)); console.log('  AGORA', await price(TradeClient, t)) }
else {
  const cat: Record<string, string> = { staff: 'weapon.staff', wand: 'weapon.wand', gloves: 'armour.gloves', boots: 'armour.boots', ring: 'accessory.ring', bow: 'weapon.bow', amulet: 'accessory.amulet' }
  const qs = m === 'unicos' ? [{ status: { option: 'securable' }, name: 'Exigência' }, ...['armour.helmet', 'accessory.belt', 'jewel', 'accessory.amulet'].map((c) => ({ c, u: true, p: 2 }))] : [[0.2, 1], [3, 3.5], [10, 12], [25, 30], [60, 70]].map(([a, b]) => ({ c: cat[m], p: a, q: b }))
  for (const q of qs as any[]) {
    if (!q.c) continue
    await sleep(8000)
    const query = { status: { option: 'securable' }, filters: { type_filters: { filters: { category: { option: q.c }, rarity: { option: q.u ? 'unique' : 'rare' } } }, trade_filters: { filters: { price: { min: q.p, max: q.q ?? 40, option: 'divine' }, indexed: { option: '3days' } } } } }
    const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify({ query, sort: { price: 'asc' } }) })).json().catch(() => ({}))
    if (!s.result?.length) { console.log('sem amostra', q, s.error); continue }
    const g: any = await (await fetch(`${api}/fetch/${s.result.slice(20, 30).join(',')}?query=${s.id}`, { headers: H })).json()
    for (const x of [g.result[0], g.result[6]].filter(Boolean)) {
      const t = ptText(x.item)
      console.log(`== ${x.item.name} | pedem ${x.listing.price.amount} ${x.listing.price.currency}`)
      console.log('  ANTES', await price(Old, t, oldParse)); console.log('  AGORA', await price(TradeClient, t))
    }
  }
}
console.log('limites', policy)
