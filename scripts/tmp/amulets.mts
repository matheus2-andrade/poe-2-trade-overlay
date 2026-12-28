import { join } from 'node:path'
import { TradeClient } from '../../src/main/trade/client'
import { parseItemText } from '../../src/shared/itemText'
import { buildFeatureQuery, rareSteps } from '../../src/shared/tradeQuery'
import { PriceService } from '../../src/main/prices/service'
const UA = 'vaalet-cli/0.4 (uso pessoal)'
const headers = { 'User-Agent': UA, 'Content-Type': 'application/json' }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const svc = new PriceService({ dataDir: '.cache/prices', fetchFn: (u: any, i: any) => fetch(u, i), userAgent: () => UA, league: () => 'auto' } as never)
const snap = (await svc.refresh()).snapshot!
const league = snap.league.name
const R: Record<string, number> = { exalted: 1, divine: snap.divineInExalted, chaos: snap.items.find((i) => i.id === 'chaos')!.exalted, annul: snap.items.find((i) => i.id === 'annul')?.exalted ?? 0, mirror: snap.items.find((i) => i.id === 'mirror')?.exalted ?? 0 }
console.log(league, JSON.stringify(R))
const toEx = (a: number, c: string) => (R[c] ? a * R[c] : null)
const client = new TradeClient(join(process.cwd(), '.cache'), ((u: string, i?: RequestInit) => fetch(u, i)) as never, () => UA)
const base = 'https://www.pathofexile.com/api/trade2'
const clean = (s: string) => s.replace(/\[([^\]|]+\|)?([^\]]+)\]/g, '$2')
let sellers: string[] = []
const alias = (n: string) => { let i = sellers.indexOf(n); if (i < 0) i = sellers.push(n) - 1; return 'V' + i }
async function q(title: string, body: any, max = 10, full = true) {
  await sleep(11000)
  const s: any = await (await fetch(`${base}/search/poe2/${encodeURIComponent(league)}`, { method: 'POST', headers, body: JSON.stringify(body) })).json().catch(() => ({}))
  console.log(`\n## ${title}: total ${s.total} ${s.error?.message ?? ''}`)
  const out: any[] = []
  for (let i = 0; i < Math.min(max, s.result?.length ?? 0); i += 10) {
    await sleep(1200)
    const f: any = await (await fetch(`${base}/fetch/${s.result.slice(i, i + 10).join(',')}?query=${s.id}`, { headers })).json().catch(() => ({}))
    out.push(...(f.result ?? []).filter(Boolean))
  }
  for (const { listing: l, item: it } of out) {
    const p = l.price ?? {}
    const ex = toEx(p.amount, p.currency)
    console.log(`${p.amount} ${p.currency} (${ex === null ? '?' : (ex / R.divine).toFixed(2) + ' div'}) ${alias(l.account.name)} ${l.indexed?.slice(0, 10)} | ${it.name} ${it.typeLine} ilvl${it.ilvl}${it.corrupted ? ' CORR' : ''}${it.fractured ? ' FRAT' : ''}` + (full ? ' | ' + [...(it.implicitMods ?? []), ...(it.explicitMods ?? [])].map((m: any) => clean(m.description ?? m)).join('; ') : ''))
  }
  return out
}
const items = {
  A: `Classe do Item: Amuletos
Raridade: Raro
Rosário da Corrupção
Amber Amulet
--------
Requer: Nível 60
--------
Nível do Item: 80
--------
{ Modificador Implícito — Atributo }
+10(10-15) à Força
--------
{ Modificador de Prefixo "X" (Nível: 1) }
Dano mágico aumentado em 40(42-48)%
{ Modificador de Prefixo "X" (Nível: 1) }
Escudo de energia máximo aumentado em 26(21-26)%
{ Modificador de Sufixo "X" (Nível: 1) }
+2 ao nível de todas as habilidades de projétil
{ Modificador de Sufixo "X" (Nível: 1) }
+22(20-22) a todos os atributos
{ Modificador de Sufixo "X" (Nível: 1) }
+32(31-35)% à resistência a dano de fogo`,
  B: `Classe do Item: Amuletos
Raridade: Raro
Pingente da Mágoa
Lunar Amulet
--------
Requer: Nível 48
--------
Nível do Item: 60
--------
{ Modificador Implícito — Defesas }
+22(20-30) de escudo de energia máximo
--------
{ Modificador de Prefixo "X" (Nível: 1) }
+114(105-124) de mana máximo
{ Modificador de Sufixo "X" (Nível: 1) }
+2 ao nível de todas as habilidades de lacaio
{ Modificador de Sufixo "X" (Nível: 1) }
+7(6-10)% à resistência a dano de fogo
{ Modificador de Sufixo "X" (Nível: 1) }
6.7(6.1-9) de regeneração de vida por segundo`
}
const stat = (f: any, min: number | null, max?: number) => ({ id: f.id, value: { ...(min === null ? {} : { min }), ...(max === undefined ? {} : { max }) } })
await client.ensureData('pt')
const stats: any = await (await fetch(`${base}/data/stats`, { headers })).json()
const spellId = stats.result.find((g: any) => g.id === 'explicit').entries.find((e: any) => /to Level of all \[?.*Spell.*\]? ?Skills$/i.test(e.text) && !/Fire|Cold|Light|Chaos|Phys/.test(e.text))
console.log('nivel de magias', JSON.stringify(spellId))
for (const [k, text] of Object.entries(items)) {
  const item = parseItemText(text)!
  const d = client.describe(item)
  console.log(`\n===== ${k} unread=${d.unread} ${d.category}\n` + d.features.map((f) => `${f.id} ${f.label} v=${f.value} ${f.range ?? ''} ${f.minor ? 'fraco' : ''}`).join('\n'))
  await sleep(11000)
  const r: any = await client.search(item, league, toEx)
  console.log('APP', JSON.stringify({ ...r, rows: undefined, compared: { basis: r.compared?.basis }, message: r.message }), client.lastPrices.join(', '))
  const step = rareSteps(d.features)[0]
  const appQ: any = buildFeatureQuery(item, step.features, { ...step, category: d.category, baseType: d.baseType })
  console.log(JSON.stringify(appQ))
  await q('comparaveis do app', appQ, k === 'A' ? 40 : 20)
  // o proprio anuncio: valores exatos
  const exact = d.features.map((f) => stat(f, f.value!, f.value!))
  const own = await q('o proprio anuncio', { query: { status: { option: 'any' }, type: item.baseType, stats: [{ type: 'and', filters: exact }] }, sort: { price: 'asc' } })
  const mine = own.find((o) => o.listing.price?.amount === 400) ?? own[0]
  if (mine && k === 'A' || mine && !(globalThis as any).shop) {
    ;(globalThis as any).shop = true
    const acc = { trade_filters: { filters: { account: { input: mine.listing.account.name } } } }
    const shop = await q('loja do vendedor, caro primeiro', { query: { status: { option: 'any' }, filters: acc }, sort: { price: 'desc' } }, 100, false)
    const c: Record<string, number> = {}
    for (const o of shop) { const p = o.listing.price; const key = p ? `${p.amount} ${p.currency}` : 'sem preco'; c[key] = (c[key] ?? 0) + 1 }
    console.log('PRECOS DA LOJA', JSON.stringify(c))
  }
  const strong = d.features.filter((f) => !f.minor)
  const skill = strong.find((f) => /nível de todas/.test(f.label))!
  const others = strong.filter((f) => f !== skill)
  const cat = { type_filters: { filters: { category: { option: 'accessory.amulet' }, rarity: { option: 'nonunique' } } } }
  await q('+3 no nivel, resto igual ou melhor', { query: { status: { option: 'securable' }, filters: cat, stats: [{ type: 'and', filters: [stat(skill, 3), ...others.map((f) => stat(f, f.value! * 0.92))] }] }, sort: { price: 'asc' } })
  if (k === 'A') {
    if (spellId) await q('trocando projetil por +2 em todas as magias', { query: { status: { option: 'securable' }, filters: cat, stats: [{ type: 'and', filters: [{ id: spellId.id, value: { min: 2 } }, ...others.map((f) => stat(f, f.value! * 0.92))] }] }, sort: { price: 'asc' } })
  }
}
