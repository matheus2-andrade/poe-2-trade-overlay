import { TradeClient } from '../src/main/trade/client'
import { parseItemText } from '../src/shared/itemText'
import { summarize, buildFeatureQuery, stepsFor } from '../src/shared/tradeQuery'
import { clean, ptText } from './ptText.mjs'
const m = process.argv[2], UA = 'vaalet-cli/0.4 (uso pessoal)', H = { 'User-Agent': UA, 'Content-Type': 'application/json' }, L = 'Conquerors of Wraeclast', api = 'https://br.pathofexile.com/api/trade2'
const R: Record<string, number> = { exalted: 1, divine: 321, chaos: 20, annul: 60, alch: 0.3, regal: 0.4, vaal: 1, aug: 0.1 }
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

const B: Record<string, [any, string?]> = { goldring: [{}, 'Anel de Ouro'], lunar: [{}, 'Amuleto Lunar'], utility: [{}, 'Cinto de Utilidade'], quiver: [{}, 'Aljava Visceral'], bow: [{ category: { option: 'weapon.bow' } }], cross: [{ category: { option: 'weapon.crossbow' } }], staff: [{ category: { option: 'weapon.warstaff' } }], chest: [{ category: { option: 'armour.chest' } }], detached: [{}, 'Anel Desmontado'], ruby: [{}, 'Anel de Rubi'] }
const seen = new Set()
for (const [lo, hi] of [[0.1, 0.9], [1, 2], [4, 12]]) {
  const r = await find(B[m][0], lo, hi, B[m][1]); if (r.err) console.log(r.err)
  const x = r.items[3] ?? r.items[0]; if (!x) continue
  console.log(`== ${x.item.baseType} pedem ${x.listing.price.amount} ${x.listing.price.currency}, implícito: ${(x.item.implicitMods ?? []).map((q: any) => clean(q.description)).join(' / ')} | base conta: ${(cs[1][1] as any).describe(parseItemText(ptText(x.item))!).ownBase}`)
  await run(ptText(x.item))
}
