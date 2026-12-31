import { TradeClient } from '../src/main/trade/client'
import { parseItemText } from '../src/shared/itemText'
import { summarize, buildFeatureQuery, stepsFor } from '../src/shared/tradeQuery'
import { clean, ptText } from './ptText.mjs'
const m = process.argv[2], UA = 'vaalet-cli/0.4 (uso pessoal)', H = { 'User-Agent': UA, 'Content-Type': 'application/json' }, L = 'Conquerors of Wraeclast', api = 'https://br.pathofexile.com/api/trade2'
const R: Record<string, number> = { exalted: 1, divine: 303, chaos: 12, annul: 60, alch: 0.3, regal: 0.4, vaal: 1, aug: 0.1 }
const post = async (body: any) => { await new Promise((r) => setTimeout(r, 6500)); const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify(body) })).json(); if (!s.result?.length) return { total: s.total, err: s.error?.message, items: [] as any[] }; const g: any = await (await fetch(`${api}/fetch/${s.result.slice(0, 10).join(',')}?query=${s.id}`, { headers: H })).json(); return { total: s.total, items: (g.result ?? []).filter(Boolean) } }
const show = (l: string, r: any) => { const p = r.items.map((x: any) => x.listing.price).filter(Boolean); console.log(`  ${l}: ${r.total} anúncios, sugerido ${summarize(p.map((x: any) => (R[x.currency] ?? 0) * x.amount))?.suggested} ex | ${r.err ?? p.map((x: any) => x.amount + ' ' + x.currency).join(', ')}`) }
const SPIRIT = { type: 'count', value: { min: 1 }, filters: ['3981240776', '2704225257'].map((n) => ({ id: 'implicit.stat_' + n })) }
const c: any = new TradeClient('.cache', ((u: string, i: any) => fetch(u, i)) as never, () => UA); await c.ensureData('pt')
let log: string[] = []
const c2: any = new TradeClient('.cache', (async (u: string, i: any) => { const r = await fetch(u, i); if (u.includes('/search/')) { const b: any = await r.clone().json().catch(() => ({})); log.push(`${b.total ?? b.error?.message?.slice(0, 40)}${i.body.includes('1day') ? ' (1 dia)' : ''}`) } return r }) as never, () => UA)
await c2.ensureData('pt')
async function run(t: string) {
  const i = parseItemText(t)!, d = c2.describe(i)
  log = []
  let r: any = await c2.search(i, L, (a: number, x: string) => (R[x] ? a * R[x] : null))
  if (r.kind === 'wait') { await new Promise((q) => setTimeout(q, (r.seconds + 1) * 1000)); r = await c2.search(i, L, (a: number, x: string) => (R[x] ? a * R[x] : null)) }
  console.log('  APP', r.kind, r.message?.slice(0, 90) ?? '', r.suggested, r.compared?.basis, r.total, '| buscas:', log.join(' ; '))
  const step = stepsFor(i, d.features)[r.compared?.step ?? 0]
  const b: any = buildFeatureQuery(i, step.features, { slack: step.slack, missing: step.missing, category: undefined, baseType: d.baseType })
  show('mesma comparação, só esta base', await post(b))
  console.log('  ', d.features.map((f: any) => (f.minor ? '~' : '') + f.label + (f.alternatives?.length ? '[2 ids]' : '')).join(' / '))
}
{
  const [lo, hi] = ({ solar1: [0.5, 1], solar2: [2, 4], solar3: [8, 30], solar4: [4, 8] } as any)[m]
  const r = await post({ query: { status: { option: 'securable' }, type: 'Amuleto Solar', stats: [{ type: 'and', filters: [] }], filters: { type_filters: { filters: { rarity: { option: 'rare' } } }, misc_filters: { filters: { corrupted: { option: 'false' } } }, trade_filters: { filters: { indexed: { option: '1day' }, price: { min: lo, max: hi, option: 'divine' } } } } }, sort: { price: 'asc' } })
  if (!r.items.length) console.log('vazio', r)
  for (const x of [r.items[0], r.items[5]].filter(Boolean)) { console.log(`== pedem ${x.listing.price.amount} ${x.listing.price.currency}`); await run(ptText(x.item)) }
}
