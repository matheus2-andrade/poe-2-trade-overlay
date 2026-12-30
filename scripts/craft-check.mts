/**
 * Passa itens reais do trade pela avaliação de crafting do app e mostra a conta de cada um.
 * Uso: npx tsx scripts/craft-check.mts <categoria do trade> [preço mínimo em divine] [magic|rare|full]
 */
import { join } from 'node:path'
import { checkCraft } from '../src/main/craft'
import { PriceService } from '../src/main/prices/service'
import { TradeClient } from '../src/main/trade/client'
import { modClass, planEssences, readAffixes, readCraft, type EssenceTable, type ModTable } from '../src/shared/craft'
import table from '../src/shared/craftMods.json'
import essenceTable from '../src/shared/essences.json'
import { parseItemText } from '../src/shared/itemText'
import { buildIndex, findPrice } from '../src/shared/lookup'
import { readMods } from '../src/shared/tradeData'
import { ptText } from './ptText.mjs'

const [category = 'accessory.ring', min = '1', rarity = 'rare'] = process.argv.slice(2)
const UA = 'vaalet-cli/0.4 (uso pessoal)'
const api = 'https://br.pathofexile.com/api/trade2'
const headers = { 'User-Agent': UA, 'Content-Type': 'application/json' }
const fetchFn = ((u: string, i?: RequestInit) => fetch(u, i)) as never

const prices = new PriceService({ dataDir: join(process.cwd(), '.cache', 'prices'), fetchFn, userAgent: () => UA, league: () => 'auto' })
const snap = (await prices.refresh()).snapshot
if (!snap) throw new Error('sem preços')
const index = buildIndex(snap)
const cost = (name: string): number | null => findPrice(index, name)?.exalted ?? null
for (const n of ['Exalted Orb', 'Greater Exalted Orb', 'Perfect Exalted Orb', 'Regal Orb', 'Greater Regal Orb', 'Perfect Regal Orb', 'Omen of Sinistral Exaltation', 'Omen of Dextral Exaltation']) console.log(n, cost(n))

const trade = new TradeClient(join(process.cwd(), '.cache'), fetchFn, () => UA)
await Promise.all([trade.ensureData('pt'), trade.ensureData('en')])
const essences = Object.values((essenceTable as unknown as EssenceTable).classes).flat()
const names = [...new Set(essences.map((e) => e[0]))]
console.log('ESSÊNCIAS SEM PREÇO', names.filter((n) => cost(n) === null).join(', '), '| SEM NOME EM PORTUGUÊS', names.filter((n) => !trade.portugueseNames?.[n.toLowerCase()]).join(', '))
console.log('MODS DE ESSÊNCIA SEM STAT NO TRADE', [...new Set(essences.map((e) => e[4]))].filter((t) => !readMods(t.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, '$1').split('\n'), trade.statMatchers('en'), { preferLocal: true }).mods.length).map((t) => t.replace(/[\d.]+/g, '#')).filter((t, i, l) => l.indexOf(t) === i).join(' | '))
const missing = new Set<string>()
for (const m of (table as unknown as ModTable).mods) {
  const lines = m[4].replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, '$1').split('\n')
  for (const preferLocal of [true, false]) if (!readMods(lines, trade.statMatchers('en'), { preferLocal }).mods.length) missing.add(m[4].replace(/[\d.]+/g, '#'))
}
console.log('MODS DA TABELA SEM STAT NO TRADE', missing.size, [...missing].join(' | '))

const league = snap.league.id
const toEx = (a: number, c: string): number | null => {
  const e = snap.items.find((i) => i.category === 'Currency' && i.id === c)
  return e ? a * e.exalted : c === 'exalted' ? a : null
}
const query = {
  status: { option: 'securable' },
  stats: rarity === 'magic' ? [] : [{ type: 'and', filters: [{ id: 'pseudo.pseudo_number_of_affix_mods', value: rarity === 'full' ? { min: 6 } : { max: 5 } }] }],
  filters: {
    type_filters: { filters: { rarity: { option: rarity === 'full' ? 'rare' : rarity }, category: { option: category }, ilvl: { min: 80 } } },
    misc_filters: { filters: { corrupted: { option: 'false' } } },
    trade_filters: { filters: { indexed: { option: '1day' }, price: { min: Number(min), option: 'divine' } } }
  }
}
const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(league)}`, { method: 'POST', headers, body: JSON.stringify({ query, sort: { price: 'asc' } }) })).json()
if (!s.result?.length) throw new Error(`sem amostra: ${JSON.stringify(s).slice(0, 300)}`)
const f: any = await (await fetch(`${api}/fetch/${s.result.slice(0, 10).join(',')}?query=${s.id}`, { headers })).json()
for (const x of [f.result[1], f.result[7]].filter(Boolean)) {
  const text = ptText(x.item)
  const item = parseItemText(text)!
  console.log(`\n== ${item.name} (${item.baseType}) nível ${item.itemLevel} | anunciado por ${x.listing.price.amount} ${x.listing.price.currency} | ${readAffixes(item.lines).map((a) => a.side).join('')}`)
  console.log(item.itemClass, modClass(item), JSON.stringify((trade as any).policy))
  console.log(text.split('--------').slice(-2).join('').replace(/\{[^}]*\}\n/g, ''))
  const read = readCraft(item, trade.statMatchers('pt'), trade.statMatchers('en'), table as unknown as ModTable)
  if (typeof read !== 'string') console.log('ESSÊNCIAS QUE SERVEM', planEssences(read, essenceTable as unknown as EssenceTable, cost).map((e) => `${e.name} ${Math.round(e.cost)} ex${e.loses ? ` (${e.loses.matter}/${e.loses.total})` : ''}`).join(', '))
  const t0 = Date.now()
  let searches = 0
  let today = await trade.search(item, league, toEx)
  while (today.kind === 'wait') {
    await new Promise((ok) => setTimeout(ok, 5000))
    today = await trade.search(item, league, toEx)
  }
  const r = await checkCraft(item, { trade, today, league, toExalted: toEx, cost, alive: () => true, onState: () => searches++ })
  console.log(`${Math.round((Date.now() - t0) / 1000)} s, ${searches} passos\n${JSON.stringify(r, null, 1)}`)
}
