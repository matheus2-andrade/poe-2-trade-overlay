/** Busca de melhoria ponta a ponta no trade de verdade (roda no CI, que alcança a GGG). Uso: npx tsx scripts/upgrade-check.mts <anel|luva|varinha|bota> */
import { join } from 'node:path'
import { parseItemText } from '../src/shared/itemText'
import type { UpgradeSearch } from '../src/shared/upgrade'
import { TradeClient } from '../src/main/trade/client'
import { BEHEMOTH_PALM } from '../test/fixtures/itens-en'

const league = process.env.LEAGUE ?? 'Conquerors of Wraeclast'
const toEx = (amount: number, cur: string): number | null => {
  const v = ({ exalted: 1, divine: 300, chaos: 12 } as Record<string, number>)[cur]
  return v ? amount * v : null
}
const ITEMS: Record<string, { text: string; add: RegExp[]; budget: number | null; first?: RegExp }> = {
  anel: {
    text: 'Classe do Item: Anéis\nRaridade: Raro\nNó Agonia\nAnel Prismático\n--------\nNível do Item: 80\n--------\n{ Modificador Implícito }\n+8(7-10)% a todas as resistências elementais\n--------\n{ Modificador de Prefixo }\n+71 de vida máxima\n{ Modificador de Sufixo }\n+21% à resistência a dano elétrico',
    add: [/caos/i],
    budget: 100
  },
  luva: { text: BEHEMOTH_PALM, add: [/Vida total/], budget: 12000 },
  varinha: {
    text: 'Item Class: Wands\nRarity: Rare\nTest Song\nWithered Wand\n--------\nItem Level: 80\n--------\n{ Prefix Modifier }\n70% increased Spell Damage\n{ Suffix Modifier }\n+2 to Level of all Chaos Spell Skills',
    add: [/increased Cast Speed/],
    budget: 900
  },
  bota: {
    text: 'Item Class: Boots\nRarity: Rare\nTest Stride\nTest Boots\n--------\nEvasion Rating: 200 (augmented)\n--------\nItem Level: 80\n--------\n{ Prefix Modifier }\n20% increased Movement Speed\n{ Prefix Modifier }\n+60 to maximum Life\n{ Suffix Modifier }\n+30% to Cold Resistance',
    add: [/fogo/],
    budget: 600,
    first: /^Evasão$/
  },
  arco: {
    text: 'Item Class: Bows\nRarity: Rare\nTest Bow\nTest Bow\n--------\nPhysical Damage: 100-200 (augmented)\nAttacks per Second: 1.20\n--------\nItem Level: 80\n--------\n{ Prefix Modifier }\n100% increased Physical Damage',
    add: [/Critical Hit Chance/],
    budget: 900
  }
}

const it = ITEMS[process.argv[2] ?? 'anel']
const raw = async (u: string, i?: RequestInit): Promise<Response> => {
  const r = await fetch(u, i)
  if (process.env.RAW && u.includes('/fetch/')) {
    const x = ((await r.clone().json()) as any).result?.[0]?.item
    console.log('CRU', JSON.stringify({ keys: Object.keys(x ?? {}), extended: x?.extended, requirements: x?.requirements, properties: x?.properties, rune: x?.runeMods }).slice(0, 2500))
  }
  if (u.includes('/search/')) console.log('BUSCA', i?.body)
  return r
}
const client = new TradeClient(join(process.cwd(), '.cache'), raw as never, () => 'vaalet-cli/0.3 (uso pessoal)')
const item = parseItemText(it.text)!
const data = (await client.describeUpgrade(item))!
console.log('manter:', data.rows.map((r) => `${r.on ? '[x]' : '[ ]'} ${r.label} ${r.limit}`).join(' | '))
console.log('faltando:', data.missing.map((m) => `${m.label} ≥ ${m.min}`).join(' | '))
const add = it.add.map((re) => data.missing.find((m) => re.test(m.label))!)
const first = it.first ? data.rows.find((r) => it.first!.test(r.label))!.id : add[0].id
const search: UpgradeSearch = { id: 1, rows: data.rows, add: add.map((a) => ({ id: a.id, min: a.min })), budget: it.budget, first, anyCorruption: false }
const r = await client.searchUpgrade(item, search, league, toEx)
if (r.kind !== 'upgrades') {
  console.log(r)
  process.exit(1)
}
console.log(`total ${r.total}${r.oneMissing ? ' (falta um)' : ''}`)
for (const l of r.rows) console.log(`- ${l.amount} ${l.currency} ${l.name} nv ${l.level}: ${l.changes.map((c) => `${c.good ? '+' : '-'}${c.kind} ${c.text}${c.diff === null ? '' : ` (${c.diff})`}`).join('; ')}`)
