import { TradeClient } from '../src/main/trade/client'
import { parseItemText } from '../src/shared/itemText'
import { readMods, readOptions } from '../src/shared/tradeData'
import { clean, ptText } from './ptText.mjs'
const m = process.argv[2], en = m.startsWith('en'), UA = 'vaalet-cli/0.4 (uso pessoal)', H = { 'User-Agent': UA, 'Content-Type': 'application/json' }, L = 'Conquerors of Wraeclast', api = `https://${en ? 'www' : 'br'}.pathofexile.com/api/trade2`
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const R: Record<string, number> = { exalted: 1, divine: 303, chaos: 12, annul: 60, alch: 0.3, regal: 0.4, vaal: 1 }
const c: any = new TradeClient('.cache', ((u: string, i: any) => fetch(u, i)) as never, () => UA)
await c.ensureData(en ? 'en' : 'pt')
const ms = c.matchers[en ? 'en' : 'pt']
const s = async (query: any) => { await sleep(6000); const b: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify({ query: { status: { option: 'securable' }, ...query }, sort: { price: 'asc' } }) })).json(); if (!b.result?.length) { console.log('vazio', b.total, b.error?.message); return [] } const g: any = await (await fetch(`${api}/fetch/${b.result.slice(0, 10).join(',')}?query=${b.id}`, { headers: H })).json(); return (g.result ?? []).filter(Boolean).map((x: any) => ({ ...x, total: b.total })) }
if (m === 'valores') {
  for (const [id, a, b, cat] of [['3552135623', -10, -7, 'armour'], ['2267564181', -4, -3, 'armour'], ['474294393', -10, 10, 'accessory']] as any) for (const v of [{ max: a }, { min: b }]) {
    const l = await s({ stats: [{ type: 'and', filters: [{ id: 'explicit.stat_' + id, value: v }] }], filters: { type_filters: { filters: { rarity: { option: 'unique' } } } } })
    console.log(id, JSON.stringify(v), l[0]?.total, l.slice(0, 4).map((x: any) => x.item.name + ': ' + clean((x.item.explicitMods ?? []).find((e: any) => e.hash?.includes(id))?.description ?? '?')).join(' ; '))
  }
} else if (m.startsWith('precos')) {
  const O = (await import('../old/src/main/trade/client' as string)).TradeClient, op = (await import('../old/src/shared/itemText' as string)).parseItemText
  const f = (cl: any, i: any) => cl.search(i, L, (a: number, x: string) => (R[x] ? a * R[x] : null))
  const o = new O('.cache', ((u: string, i: any) => fetch(u, i)) as never, () => UA)
  for (const name of [['Pragmatismo', 2], ['Passo de Atziri', 1]] as any) {
    const x = (await s({ name: name[0], stats: [{ type: 'and', filters: [] }], filters: { trade_filters: { filters: { price: { min: name[1], option: 'divine' } } } } }))[0]; if (!x) continue
    const t = ptText(x.item); console.log('==', name[0], 'pedem', x.listing.price.amount, x.listing.price.currency)
    for (const [n, cl, p] of [['ANTES', o, op], ['AGORA', c, parseItemText]] as any) { await sleep(11000); const r = await f(cl, p(t)); console.log(n, r.suggested, r.compared?.basis, r.total, 'avisa', r.compared?.unread, r.compared?.features.map((q: any) => q.label).join(' / ')) }
  }
} else {
  const cats: any = { br1: ['armour.chest', 'armour.helmet', 'armour.gloves', 'armour.boots'], br2: ['accessory.ring', 'accessory.amulet', 'accessory.belt', 'jewel'], br3: ['weapon.onemelee', 'weapon.twomelee', 'weapon.caster', 'armour.shield'], en1: ['armour.chest', 'armour.helmet', 'accessory.ring', 'accessory.amulet'], en3: ['armour.gloves', 'armour.boots', 'accessory.belt', 'weapon.caster'], en2: ['weapon.onemelee', 'weapon.twomelee', 'armour.shield', 'jewel'] }
  const seen = new Set<string>(); let n = 0, bad = 0
  for (const cat of cats[m]) for (const [min, max] of [[1, 3], [5, 40]]) for (const x of await s({ stats: [{ type: 'and', filters: [] }], filters: { type_filters: { filters: { category: { option: cat }, rarity: { option: 'unique' } } }, trade_filters: { filters: { price: { min, max, option: 'divine' } } } } })) {
    const it = x.item, i = parseItemText(en ? [`Item Class: X`, 'Rarity: Unique', it.name, it.typeLine, '--------', ...(it.properties ?? []).slice(1).filter((p: any) => p.values.length).map((p: any) => `${clean(p.name)}: ${p.values[0][0]}`), '--------', ...(it.explicitMods ?? []).flatMap((e: any) => ['{ Unique Modifier }', clean(e.description)])].join('\n') : ptText(it))!
    const u = readMods(i.lines, ms, readOptions(i)).unread
    n++; if (u.length) bad++; if (c.describe(i).unread) console.log('AVISA', it.name, c.describe(i).unread)
    for (const t of u) if (!seen.has(t)) { seen.add(t); const e = (it.explicitMods ?? []).find((q: any) => clean(q.description).includes(t)); const id = String(e?.hash ?? '').replace('stat.', ''); console.log('NÃO LIDO', it.name, '|', t, '|', id, '| LISTA:', ms.filter((q: any) => q.id === id).map((q: any) => q.text).join(' // ') || '-') }
  }
  console.log('itens', n, 'com mod não lido', bad)
}
