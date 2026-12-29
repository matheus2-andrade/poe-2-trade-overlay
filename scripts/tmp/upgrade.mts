import { join } from 'node:path'
import { parseItemText } from '../../src/shared/itemText'
import { buildFeatureQuery, bound } from '../../src/shared/tradeQuery'
import { TradeClient } from '../../src/main/trade/client'
import { BEHEMOTH_PALM } from '../../test/fixtures/itens-en'
const RING = `Item Class: Rings
Rarity: Rare
Test Knot
Prismatic Ring
--------
Item Level: 80
--------
{ Implicit Modifier }
+8(7-10)% to all Elemental Resistances
--------
{ Prefix Modifier }
+71 to maximum Life
{ Suffix Modifier }
+21% to Lightning Resistance`
const H = 'https://www.pathofexile.com/api/trade2'
const headers = { 'User-Agent': 'vaalet-cli/0.3', 'Content-Type': 'application/json', Accept: 'application/json' }
const sleep = (s: number) => new Promise((r) => setTimeout(r, s * 1000))
const lg = ((await (await fetch(`${H}/data/leagues`, { headers })).json()) as any).result
console.log('ligas', lg.map((l: any) => l.id).join(', '))
const league = lg[0].id
async function run(name: string, q: any, n = 5) {
  await sleep(13)
  const res = await fetch(`${H}/search/poe2/${encodeURIComponent(league)}`, { method: 'POST', headers, body: JSON.stringify(q) })
  const b: any = await res.json().catch(() => ({}))
  console.log(`\n### ${name}: HTTP ${res.status} total=${b.total} ${b.error ? JSON.stringify(b.error) : ''} limite=${res.headers.get('x-rate-limit-ip')}`)
  if (!b.result?.length) return
  const f: any = await (await fetch(`${H}/fetch/${b.result.slice(0, n).join(',')}?query=${b.id}`, { headers })).json()
  for (const x of f.result ?? []) console.log('-', x?.listing?.price?.amount, x?.listing?.price?.currency, '|', x?.item?.baseType, '|', JSON.stringify(x?.item?.explicitMods), '| pseudo', JSON.stringify(x?.item?.pseudoMods))
  return f
}
const client = new TradeClient(join(process.cwd(), '.cache'), ((u: string, i?: RequestInit) => fetch(u, i)) as never, () => 'vaalet-cli/0.3')
await client.ensureData('en')
const price = (max: number, option?: string) => ({ filters: { price: { max, ...(option ? { option } : {}) } } })
const CHAOS = { id: 'pseudo.pseudo_total_chaos_resistance', value: { min: 10 } }
const make = (text: string, extra: any[], p?: any, sort: any = { price: 'asc' }) => {
  const item = parseItemText(text)!
  const d = client.describe(item)
  const fs = d.features.filter((f) => !f.minor && !f.addon)
  const q: any = buildFeatureQuery(item, fs, { slack: { value: 0 }, category: d.category })
  if (extra.length) q.query.stats = [...(q.query.stats ?? []), { type: 'and', filters: extra }]
  if (p) q.query.filters.trade_filters = p
  q.sort = sort
  return { q, fs }
}
const r = make(RING, [])
console.log('atributos do anel', r.fs.map((f) => `${f.label}=${f.value} ${JSON.stringify(bound(f, { value: 0 }))}`))
await run('anel: manter tudo', r.q)
await run('anel: manter + caos', make(RING, [CHAOS]).q)
await run('anel: manter + caos, max 1 divine', make(RING, [CHAOS], price(1, 'divine')).q, 10)
await run('anel: manter + caos, max 100 sem moeda', make(RING, [CHAOS], price(100)).q, 10)
await run('anel: idem, do mais caro ao mais barato', make(RING, [CHAOS], price(100), { price: 'desc' }).q, 10)
await run('anel: idem, ordenado pela vida total', make(RING, [CHAOS], price(100), { 'stat.pseudo.pseudo_total_life': 'desc' }).q, 10)
const g = make(BEHEMOTH_PALM, [])
console.log('atributos da luva', g.fs.map((f) => `${f.label}=${f.value}`))
await run('luva: manter tudo', g.q)
await run('luva: manter + vida 60', make(BEHEMOTH_PALM, [{ id: 'pseudo.pseudo_total_life', value: { min: 60 } }]).q)
const w = make(RING, [], price(300))
w.q.query.stats.push({ type: 'weight', value: { min: 1 }, filters: [{ id: 'pseudo.pseudo_total_life', value: { weight: 1 } }, { id: 'pseudo.pseudo_total_elemental_resistance', value: { weight: 0.5 } }, { id: 'pseudo.pseudo_total_chaos_resistance', value: { weight: 1 } }] })
w.q.sort = { 'statgroup.1': 'desc' }
await run('anel: nota somada', w.q, 10)
