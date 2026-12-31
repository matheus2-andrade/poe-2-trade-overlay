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
async function run(t: string) {
  const i = parseItemText(t)!, d = c.describe(i)
  const imp = i.lines.map((l) => /([+-]?\d+)(?:\([^)]*\))? de esp/.exec(l)?.[1]).find(Boolean)
  const step = stepsFor(i, d.features)[0]
  const q = (base: boolean, spirit: boolean) => { const b: any = buildFeatureQuery(i, step.features, { slack: step.slack, category: base ? undefined : d.category, baseType: d.baseType, recent: true }); if (spirit) b.query.stats = [...(b.query.stats ?? []), { ...SPIRIT, filters: SPIRIT.filters.map((f) => ({ ...f, value: { min: Number(imp) } })) }]; return b }
  console.log('  ', step.features.map((f: any) => f.label + '=' + f.value).join(' / '), '| espírito', imp)
  show('qualquer base', await post(q(false, false))); show('só esta base', await post(q(true, false))); show('com o espírito', await post(q(false, true)))
}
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
else {
  const [lo, hi] = ({ solar1: [0.5, 1], solar2: [2, 4], solar3: [8, 30] } as any)[m]
  const r = await post({ query: { status: { option: 'securable' }, type: 'Amuleto Solar', stats: [{ type: 'and', filters: [] }], filters: { type_filters: { filters: { rarity: { option: 'rare' } } }, misc_filters: { filters: { corrupted: { option: 'false' } } }, trade_filters: { filters: { indexed: { option: '1day' }, price: { min: lo, max: hi, option: 'divine' } } } } }, sort: { price: 'asc' } })
  if (!r.items.length) console.log('vazio', r)
  for (const x of [r.items[0], r.items[4], r.items[8]].filter(Boolean)) { console.log(`== pedem ${x.listing.price.amount} ${x.listing.price.currency}`); await run(ptText(x.item)) }
}
