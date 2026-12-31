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
if (m === 'dele') await run(`Classe do Item: Amuletos
Raridade: Raro
Pingente da Víbora
Amuleto Solar
--------
Nível do Item: 70
--------
{ Modificador Implícito }
+10(10-15) de espírito
--------
{ Modificador de Prefixo }
+70(62-70) de escudo de energia máximo
{ Modificador de Prefixo }
+122 de vida máxima
{ Modificador de Prefixo }
Raridade de itens encontrados aumentada em 7(6-10)%
{ Modificador de Sufixo }
+9% à resistência a dano de fogo`)
else if (m.startsWith('solar')) {
  const [lo, hi] = ({ solarA: [0.3, 1], solarB: [1, 2], solarC: [4, 7], solarD: [8, 30] } as any)[m]
  const r = await find({}, lo, hi, 'Amuleto Solar'); if (r.err) console.log(r.err)
  for (const x of [r.items[1], r.items[4], r.items[7]].filter(Boolean)) { console.log(`== pedem ${x.listing.price.amount} ${x.listing.price.currency}`); await run(ptText(x.item)) }
} else {
  const cat = ({ cAmulet: 'accessory.amulet', cRing: 'accessory.ring', cChest: 'armour.chest', cBow: 'weapon.bow', cHelm: 'armour.helmet' } as any)[m]
  const r = await find({ category: { option: cat } }, 3, 60); if (r.err) console.log(r.err)
  const w = (x: any) => cs[1][1].describe(parseItemText(ptText(x.item))!).features.reduce((t: number, f: any) => t + (f.alternatives?.length ? 4 : 1), 0)
  const by = r.items.map((x: any) => [w(x), x]).sort((a: any, b: any) => b[0] - a[0]); console.log('custos', by.map((b: any) => b[0]).join(' '))
  for (const [k, x] of by.slice(0, 3)) { console.log(`== custo ${k}, pedem ${x.listing.price.amount} ${x.listing.price.currency}`); await run(ptText(x.item)) }
}
