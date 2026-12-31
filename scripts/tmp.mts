import { TradeClient } from '../src/main/trade/client'
import { parseItemText } from '../src/shared/itemText'
import { summarize, buildFeatureQuery, stepsFor } from '../src/shared/tradeQuery'
import { clean, ptText } from './ptText.mjs'
const m = process.argv[2], UA = 'vaalet-cli/0.4 (uso pessoal)', H = { 'User-Agent': UA, 'Content-Type': 'application/json' }, L = 'Conquerors of Wraeclast', api = 'https://br.pathofexile.com/api/trade2'
const R: Record<string, number> = { exalted: 1, divine: 303, chaos: 12, annul: 60, alch: 0.3, regal: 0.4, vaal: 1, aug: 0.1 }
import { TradeClient as Old } from '../old/src/main/trade/client'
const post = async (body: any) => { const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify(body) })).json(); if (!s.result?.length) return { err: s.error?.message, items: [] as any[] }; const g: any = await (await fetch(`${api}/fetch/${s.result.slice(0, 10).join(',')}?query=${s.id}`, { headers: H })).json(); return { items: (g.result ?? []).filter(Boolean) } }
let log: string[] = []
const F = (async (u: string, i: any) => { if (u.includes('/search/')) await new Promise((q) => setTimeout(q, 4500)); const r = await fetch(u, i); if (u.includes('/search/')) { const b: any = await r.clone().json().catch(() => ({})); log.push(`${b.total ?? b.error?.message?.slice(0, 24)}${i.body.includes('"type":"Amuleto Solar"') ? ' base' : ''}${i.body.includes('1day') ? ' 1dia' : ''}`) } return r }) as never
const cs: [string, any][] = [['antes', new Old('.cacheo', F, () => UA)], ['agora', new TradeClient('.cache', F, () => UA)]]
for (const [, c] of cs) await c.ensureData('pt')
const ex = (a: number, x: string) => (R[x] ? a * R[x] : null)
async function run(t: string) {
  const i = parseItemText(t)!
  for (const [n, c] of cs) {
    log = []; let r: any = await c.search(i, L, ex)
    if (r.kind === 'wait') { await new Promise((q) => setTimeout(q, (r.seconds + 1) * 1000)); r = await c.search(i, L, ex) }
    console.log(`  ${n}: ${r.kind} ${r.message?.slice(0, 60) ?? ''} ${r.suggested} ex ${r.compared?.basis} total ${r.total} base ${JSON.stringify(r.compared?.base ?? null)} saiu ${JSON.stringify(r.compared?.dropped ?? null)} | ${log.join(' ; ')}`)
  }
}
const find = (o: any, lo: number, hi: number, type?: string) => post({ query: { status: { option: 'securable' }, ...(type ? { type } : {}), stats: [{ type: 'and', filters: [] }], filters: { type_filters: { filters: { ...o, rarity: { option: 'rare' } } }, misc_filters: { filters: { corrupted: { option: 'false' } } }, trade_filters: { filters: { indexed: { option: '1day' }, price: { min: lo, max: hi, option: 'divine' } } } } }, sort: { price: 'asc' } })

const B: Record<string, string> = { b0: 'Anel de Ouro', b1: 'Amuleto de Ouro', b2: 'Anel Desmontado', b3: 'Cinto de Utilidade', b4: 'Cinto Duplo', b5: 'Aljava Visceral', b6: 'Amuleto Lunar', b7: 'Lança do Templo' }
const c: any = cs[1][1]
const r = await find({}, 1, 20, B[m]); console.log('BASE', B[m], r.err ?? '')
for (const x of [r.items[0], r.items[3], r.items[6], r.items[9]].filter(Boolean)) {
  const i = parseItemText(ptText(x.item))!; const { features } = c.describe(i); const { rareSteps } = await import('../src/shared/tradeQuery'); const step = rareSteps(features)[0]
  const go = async (sameBase: boolean) => { let q: any = await c.priceStep(i, { ...step, sameBase }, L, ex); if (q.kind === 'wait') { await new Promise((z) => setTimeout(z, (q.seconds + 1) * 1000)); q = await c.priceStep(i, { ...step, sameBase }, L, ex) } return q.kind === 'listings' ? `${q.suggested} ex (${q.total})` : q.message?.slice(0, 30) }
  console.log(`pedem ${x.listing.price.amount} ${x.listing.price.currency}: qualquer base ${await go(false)} | mesma base ${await go(true)}`)
}
