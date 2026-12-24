/**
 * Confere os preços por atributos com anúncios reais: monta o texto do item como o jogo copia,
 * passa pelo mesmo caminho do Ctrl+D e compara a sugestão com o preço pedido.
 * Uso: npx tsx scripts/pricing-backtest.mts <unicos|armas|armaduras|acessorios>
 */
import { join } from 'node:path'
import { TradeClient } from '../src/main/trade/client'
import { parseItemText } from '../src/shared/itemText'

const UA = 'poe2-trade-overlay-cli/0.4 (uso pessoal)'
const league = process.env.LEAGUE ?? 'Conquerors of Wraeclast'
const headers = { 'User-Agent': UA, 'Content-Type': 'application/json' }
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const client = new TradeClient(join(process.cwd(), '.cache'), ((u: string, i?: RequestInit) => fetch(u, i)) as never, () => UA)
const RATES: Record<string, number> = { exalted: 1, divine: 303, chaos: 12, alch: 0.3, regal: 0.4, vaal: 1, annul: 60, mirror: 600000 }
const toEx = (a: number, c: string): number | null => (RATES[c] ? a * RATES[c] : null)
const show = (v: number | null): string => (v === null ? '-' : v >= 303 ? `${(v / 303).toFixed(1)}div` : `${v.toFixed(0)}ex`)
const clean = (s: string): string => s.replace(/\[([^\]|]+\|)?([^\]]+)\]/g, '$2')

/** Texto como o do Ctrl+C detalhado, com as faixas das rolagens. */
function asText(it: any): string {
  const mod = (kind: string, m: any): string => {
    const mags = (m.mods ?? []).length === 1 ? m.mods[0].magnitudes : []
    let i = 0
    const d = clean(m.description).replace(/\d+(?:\.\d+)?/g, (n) => {
      const g = mags[i++]
      return g && g.min !== g.max && !g.min.startsWith('-') ? `${n}(${g.min}-${g.max})` : n
    })
    return `{ ${kind} }\n${d}`
  }
  const prop = (p: any): string => `${clean(p.name)}: ${p.values.map((v: any) => v[0]).join(', ')}`
  return [
    `Item Class: ${clean(it.properties?.[0]?.name ?? '')}`,
    `Rarity: ${it.rarity}`,
    ...(it.name ? [it.name] : []),
    it.typeLine,
    '--------',
    ...(it.properties ?? []).slice(1).filter((p: any) => p.values.length).map(prop),
    ...(it.sockets?.length ? [`Sockets: ${it.sockets.map(() => 'S').join(' ')}`] : []),
    '--------',
    ...(it.enchantMods ?? []).map((m: any) => `${clean(m.description)} (enchant)`),
    ...(it.runeMods ?? []).map((m: any) => `${clean(m.description)} (rune)`),
    ...(it.grantedSkills ?? []).map((g: any) => `${g.name}: ${clean(g.values[0][0])}`),
    ...(it.implicitMods ?? []).map((m: any) => mod('Implicit Modifier', m)),
    '--------',
    ...(it.explicitMods ?? []).map((m: any) => mod('Prefix Modifier', m)),
    ...(it.corrupted ? ['--------', 'Corrupted'] : [])
  ].join('\n')
}

async function sample(query: any, at: number[]): Promise<any[]> {
  // Esta busca o cliente não conta: espera para não estourar o limite do trade.
  await sleep(10_000)
  const base = 'https://www.pathofexile.com/api/trade2'
  const s: any = await (await fetch(`${base}/search/poe2/${encodeURIComponent(league)}`, { method: 'POST', headers, body: JSON.stringify({ query: { status: { option: 'securable' }, ...query }, sort: { price: 'asc' } }) })).json().catch(() => ({}))
  if (!s.result) console.log('amostra sem resposta:', s.error?.message ?? 'página de erro')
  const ids = at.map((i) => s.result?.[i]).filter(Boolean)
  if (!ids.length) return []
  const f: any = await (await fetch(`${base}/fetch/${ids.join(',')}?query=${s.id}`, { headers })).json()
  return f.result.filter(Boolean)
}

const priced = (min: number, max: number): any => ({ trade_filters: { filters: { price: { min, max, option: 'divine' }, indexed: { option: '1day' } } } })
const rare = (category: string, min: number, max: number): any => ({ filters: { type_filters: { filters: { rarity: { option: 'rare' }, category: { option: category } } }, ...priced(min, max) } })
const unique = (name: string, f: any = {}): any => ({ name, ...f })
const SETS: Record<string, [any, number[]][]> = {
  unicos: [
    [unique('Radiant Grief', { stats: [{ type: 'and', filters: [{ id: 'skill.radiance', value: { min: 20 } }] }] }), [0, 9]],
    [unique('Radiant Grief', { stats: [{ type: 'and', filters: [{ id: 'skill.radiance', value: { min: 19, max: 19 } }] }] }), [2]]
  ],
  unicos2: [
    [unique('Radiant Grief', { stats: [{ type: 'and', filters: [{ id: 'explicit.stat_1263695895', value: { min: 36 } }] }] }), [4]],
    [unique('Radiant Grief', { filters: priced(1, 2) }), [0, 20]],
    [unique('Radiant Grief', { filters: { trade_filters: { filters: { indexed: { option: '1day' } } } } }), [0]]
  ],
  conjurador: [[rare('weapon.wand', 3, 8), [0, 12, 30]], [rare('weapon.sceptre', 3, 8), [0]], [rare('weapon.staff', 3, 8), [3]]],
  armas: [[rare('weapon.crossbow', 3, 8), [0, 20]], [rare('weapon.wand', 3, 8), [0, 20]], [rare('weapon.warstaff', 1, 2), [3]], [rare('weapon.bow', 10, 20), [5]]],
  armaduras: [[rare('armour.chest', 3, 8), [0, 20]], [rare('armour.boots', 3, 8), [0, 20]], [rare('armour.helmet', 1, 2), [3]], [rare('armour.gloves', 10, 20), [5]]],
  acessorios: [[rare('accessory.amulet', 3, 8), [0, 20]], [rare('accessory.ring', 3, 8), [0, 20]], [rare('accessory.belt', 1, 2), [3]], [rare('jewel', 3, 8), [5]]]
}

for (const [query, at] of SETS[process.argv[2] ?? 'unicos']) {
  for (const x of await sample(query, at)) {
    const text = asText(x.item)
    const item = parseItemText(text)!
    let r = await client.search(item, league, toEx)
    for (let i = 0; r.kind === 'wait' && i < 3; i++) {
      await sleep(Math.min(r.seconds, 65) * 1000)
      r = await client.search(item, league, toEx)
    }
    console.log(`\n== ${item.name} (${item.baseType}) pede ${show(toEx(x.listing.price.amount, x.listing.price.currency))}${item.corrupted ? ' corrompido' : ''}`)
    if (r.kind !== 'listings') {
      console.log('  ', JSON.stringify(r))
      continue
    }
    const c = r.compared!
    console.log(`   sugere ${show(r.suggested)} | min ${show(r.min)} mediana ${show(r.median)} | ${c.basis} ${r.total}${c.better ? ` | melhores ${c.better.total} a partir de ${show(c.better.min)}` : ''} | não lidos ${c.unread}`)
    console.log(`   ${c.features.map((f) => `${f.minor ? '~' : ''}${f.label}${f.value === null || /\d/.test(f.label) ? '' : ` ${f.value.toFixed(0)}`}${f.range ? ` [${f.range}]` : ''}${f.exact ? '!' : ''}`).join(' / ')}`)
    // O stat escolhido pelo texto tem que ser o que o trade registrou no item.
    const hashes = Object.values(x.item.extended.hashes).flat().map((h: any) => h[0].split('.')[1])
    const wrong = c.features.filter((f) => f.kind === 'stat' && !f.id.startsWith('pseudo') && ![f.id, ...(f.alternatives ?? [])].some((id) => hashes.includes(id.split('.')[1])))
    for (const f of wrong) console.log('   STAT ERRADO', f.id, f.label, hashes.join(' '))
    await sleep(2500)
  }
}
