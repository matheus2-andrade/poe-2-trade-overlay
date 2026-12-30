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
if (m === 'item') {
  const T = `Classe do Item: Peitorais
Raridade: Único
O Navio Naufragado
Armadura do Cavaleiro
--------
Armadura: 519 (augmented)
Evasão: 468 (augmented)
--------
Requer: Nível 45, 41 For, 41 Des
--------
Encaixes: S S 
--------
Nível do Item: 81
--------
Armadura, evasão e escudo de energia aumentados em 18% (rune)
+40 de mana máximo (rune)
--------
{ Modificador Único — Armadura, Evasão }
Armadura e evasão aumentadas em 148(120-180)%
{ Modificador Único — Vida }
+108(80-120) de vida máxima
{ Modificador Único — Vida }
Recuperação de vida reduzida em 30%
{ Modificador Único }
33% de chance de evitar projéteis
{ Modificador Único — Dano, Físico }
Dano físico dos inimigos que atingem você é Azarado
{ Modificador Único — Armadura, Evasão }
Converte toda a armadura em evasão — Valor não escalável
--------
"O que estão olhando? Estamos
sendo atacados! Para os postos!"
- Capitão Sventura, o Azarado`
  const i = parseItemText(T)!, r = readMods(i.lines, ms, readOptions(i))
  console.log('NÃO LIDOS', r.unread); for (const x of r.mods) console.log('LIDO', x.id, x.value, x.text)
  const p: any = await c.search(i, L, (a: number, x: string) => (R[x] ? a * R[x] : null)); console.log('PREÇO', p.suggested, p.min, p.median, p.total, p.compared?.basis)
  for (const x of ms.filter((q: any) => /azarad|(converte|conversão).*armadura|armadura.*(convert|evasão)/i.test(q.text))) console.log('LISTA', x.id, JSON.stringify(x.text))
  for (const h of ['br', 'www']) { const d: any = await (await fetch(`https://${h}.pathofexile.com/api/trade2/data/stats`, { headers: H })).json(); for (const g of d.result) for (const e of g.entries) if (/2424163939/.test(e.id) || /(unlucky|azarad)/i.test(e.text)) console.log('BRUTO', h, e.id, JSON.stringify(e.text)) }
  console.log('AVISO', c.describe(i).unread)
  for (const [n, f] of [['sem o mod', []], ['com o mod', [{ id: 'explicit.stat_2424163939' }]]] as any) { const q = await s({ name: i.name, type: i.baseType, stats: [{ type: 'and', filters: f }] }); console.log(n, q[0]?.total) }
  const l = await s({ name: i.name, type: i.baseType })
  for (const x of l.slice(0, 5)) console.log(x.total, x.listing.price.amount, x.listing.price.currency, JSON.stringify(x.item.explicitMods.map((e: any) => [e.hash, e.description])))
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
