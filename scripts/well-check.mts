/**
 * Passa as opções do Poço das Almas pelo app, com os dados e os preços reais do trade.
 * Uso: npx tsx scripts/well-check.mts
 */
import { join } from 'node:path'
import { TradeClient } from '../src/main/trade/client'
import { priceWell } from '../src/main/well'
import { parseItemText } from '../src/shared/itemText'
import { optionTemplates, readOption, withOption } from '../src/shared/well'

const league = process.env.LEAGUE ?? 'Conquerors of Wraeclast'
const trade = new TradeClient(join(process.cwd(), '.cache'), ((u: string, i?: RequestInit) => fetch(u, i)) as never, () => 'vaalet-cli/0.4 (uso pessoal)')
await Promise.all([trade.ensureData('pt'), trade.ensureData('en')])
const toEx = (amount: number, cur: string): number | null => {
  const v = ({ exalted: 1, divine: 300, chaos: 12, alch: 0.3, regal: 0.4, vaal: 1 } as Record<string, number>)[cur]
  return v ? amount * v : null
}

const head = (itemClass: string, base: string, props: string): string => `Classe do Item: ${itemClass}\nRaridade: Raro\nTeste\n${base}\n--------\n${props}\n--------\nNível do Item: 80\n--------\n`
const samples: { name: string; text: string; options: string[][] }[] = [
  {
    name: 'Peitoral do print',
    text: `${head('Peitorais', 'Glorious Plate', 'Armadura: 467')}+149 de vida máxima\nRequisitos de atributo reduzidos em 30%\n+182 à resistência-limite a atordoamento\nDuração dos envenenamentos em você reduzida em 57%\nPrefixo Profanado`,
    options: [['ARMADURA AUMENTADA EM 65%'], ['64 A 142 DE DANO DE ESPINHOS FÍSICO'], ['+204 DE ARMADURA']]
  },
  {
    name: 'Anel com vida e resistências',
    text: `${head('Anéis', 'Anel Prismático', 'Requer: Nível 60')}+110 de vida máxima\n+35% à resistência a dano de fogo\n+38% à resistência a dano elétrico\nSufixo Profanado`,
    options: [['+37% À RESISTÊNCIA A DANO DE FRIO'], ['+25 DE DESTREZA'], ['+20% À RESISTÊNCIA A DANO DE CAOS']]
  },
  {
    name: 'Botas com velocidade',
    text: `${head('Botas', 'Botas', 'Escudo de Energia: 150')}Velocidade de movimento aumentada em 30%\n+90 de vida máxima\n+40% à resistência a dano de fogo\nSufixo Profanado`,
    options: [['+38% À RESISTÊNCIA A DANO DE FRIO'], ['+30 DE INTELIGÊNCIA'], ['+24% À RESISTÊNCIA A DANO DE CAOS']]
  }
]
const own = trade.statMatchers('pt')
const templates = optionTemplates(own)
console.log('modelos de mod:', templates.length)
for (const m of own) if (/espinho|resistência a dano de (frio|caos)|resistência a caos|de destreza$/i.test(m.text) && ['explicit', 'desecrated'].includes(m.group)) console.log(m.id, JSON.stringify(m.text))
const all = await (await fetch('https://www.pathofexile.com/api/trade2/data/stats', { headers: { 'User-Agent': 'vaalet-cli/0.4 (uso pessoal)' } })).json() as any
const explicit = new Set(all.result.find((g: any) => g.id === 'explicit').entries.map((e: any) => e.id.split('.')[1]))
const desecrated = all.result.find((g: any) => g.id === 'desecrated').entries
const only = desecrated.filter((e: any) => !explicit.has(e.id.split('.')[1]))
console.log('profanados', desecrated.length, 'só profanados', only.length, only.slice(0, 5).map((e: any) => `${e.id} ${e.text}`))
console.log('escondidos:', all.result.flatMap((g: any) => g.entries).filter((e: any) => /unrevealed|desecrated/i.test(e.text)).map((e: any) => `${e.id} ${e.text}`))
const count = async (stat: string): Promise<void> => {
  const r = await fetch(`https://www.pathofexile.com/api/trade2/search/poe2/${encodeURIComponent(league)}`, { method: 'POST', headers: { 'User-Agent': 'vaalet-cli/0.4 (uso pessoal)', 'Content-Type': 'application/json' }, body: JSON.stringify({ query: { status: { option: 'securable' }, stats: [{ type: 'and', filters: [{ id: stat }] }] }, sort: { price: 'asc' } }) })
  const b = await r.json() as any
  console.log(stat, r.status, b.total ?? JSON.stringify(b.error))
  await new Promise((ok) => setTimeout(ok, 3000))
}
if (only[0]) {
  await count(only[0].id)
  await count(only[0].id.replace('desecrated.', 'explicit.'))
}
for (const s of samples) {
  const item = parseItemText(s.text)!
  console.log(`\n== ${s.name}`)
  const options = s.options.map((o) => {
    const mods = readOption(o, templates, item, own)
    if (!mods) console.log('NÃO LIDA', o)
    return mods && withOption(item, mods, own, trade.statMatchers('en'))
  }).filter((o) => o !== null)
  for (const o of options) console.log(o.label, '| ganha', o.gained.join(), '|', o.features.map((f) => `${f.label}=${f.value}${f.minor ? ' (fraco)' : ''}`).join('; '))
  const t0 = Date.now()
  let searches = 0
  const spy = { priceStep: async (...a: Parameters<TradeClient['priceStep']>) => {
    const r = await trade.priceStep(...a)
    if (r.kind === 'listings') console.log(`  ${++searches}. ${a[1].basis}: ${r.total} anúncios, sugerido ${r.suggested}, meio ${r.median}`)
    else console.log('  ', JSON.stringify(r))
    return r
  } }
  const r = await priceWell(item, options, { trade: spy, league, toExalted: toEx, alive: () => true })
  console.log(`${Math.round((Date.now() - t0) / 1000)} s`, JSON.stringify(r))
}
