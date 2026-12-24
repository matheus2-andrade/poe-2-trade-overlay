/**
 * Confere o app contra o site de trade: pega anúncios reais em português, passa o texto pelo caminho do Ctrl+D
 * e compara com uma busca montada à parte, só com os stats que o próprio trade registrou no item.
 * Uso: npx tsx scripts/site-check.mts <grief|unicos|armaduras|armas|brancos>
 */
import { join } from 'node:path'
import { TradeClient } from '../src/main/trade/client'
import { adjustRows, listedAgo, startStep } from '../src/shared/adjust'
import { parseItemText } from '../src/shared/itemText'

const UA = 'poe2-trade-overlay-cli/0.4 (uso pessoal)'
const league = process.env.LEAGUE ?? 'Conquerors of Wraeclast'
const headers = { 'User-Agent': UA, 'Content-Type': 'application/json' }
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const api = 'https://br.pathofexile.com/api/trade2'
const client = new TradeClient(join(process.cwd(), '.cache'), ((u: string, i?: RequestInit) => fetch(u, i)) as never, () => UA)
const RATES: Record<string, number> = { exalted: 1, divine: 303, chaos: 12, alch: 0.3, regal: 0.4, vaal: 1, annul: 60, mirror: 600000 }
const toEx = (a: number, c: string): number | null => (RATES[c] ? a * RATES[c] : null)
const clean = (s: string): string => s.replace(/\[([^\]|]+\|)?([^\]]+)\]/g, '$2')

const RARITY: Record<string, string> = { Unique: 'Único', Rare: 'Raro', Normal: 'Normal' }

/** Texto do Ctrl+C detalhado no cliente em português. */
export function ptText(it: any): string {
  const mod = (kind: string, m: any): string => {
    const mags = (m.mods ?? []).length === 1 ? m.mods[0].magnitudes : []
    let i = 0
    return `{ ${kind} }\n${clean(m.description).replace(/\d+(?:\.\d+)?/g, (n) => {
      const g = mags[i++]
      return g && g.min !== g.max && !g.min.startsWith('-') ? `${n}(${g.min}-${g.max})` : n
    })}`
  }
  return [
    `Classe do Item: ${clean(it.properties?.[0]?.name ?? '')}`,
    `Raridade: ${RARITY[it.rarity]}`,
    ...(it.name ? [it.name] : []),
    it.typeLine,
    '--------',
    ...(it.properties ?? []).slice(1).filter((p: any) => p.values.length).map((p: any) => `${clean(p.name)}: ${p.values.map((v: any) => v[0]).join(', ')}`),
    ...(it.sockets?.length ? [`Soquetes: ${it.sockets.map(() => 'S').join(' ')}`] : []),
    '--------',
    `Nível do Item: ${it.ilvl}`,
    '--------',
    ...(it.enchantMods ?? []).map((m: any) => `${clean(m.description)} (enchant)`),
    ...(it.runeMods ?? []).map((m: any) => `${clean(m.description)} (rune)`),
    ...(it.grantedSkills ?? []).map((g: any) => `${g.name}: ${clean(g.values[0][0])}`),
    ...(it.implicitMods ?? []).map((m: any) => mod('Modificador Implícito', m)),
    '--------',
    ...(it.explicitMods ?? []).map((m: any) => mod('Modificador de Prefixo', m)),
    ...(it.corrupted ? ['--------', 'Corrompido'] : [])
  ].join('\n')
}

async function site(query: any, take = 10): Promise<{ id: string; total: number; items: any[]; error?: string }> {
  await sleep(6000)
  const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(league)}`, { method: 'POST', headers, body: JSON.stringify({ query, sort: { price: 'asc' } }) })).json().catch(() => ({ error: { message: 'página de erro' } }))
  if (!s.result?.length) return { id: s.id, total: s.total ?? 0, items: [], error: s.error?.message }
  const f: any = await (await fetch(`${api}/fetch/${s.result.slice(0, take).join(',')}?query=${s.id}`, { headers })).json().catch(() => ({}))
  return { id: s.id, total: s.total, items: (f.result ?? []).filter(Boolean) }
}
const priceOf = (x: any): string => `${x.listing.price.amount} ${x.listing.price.currency}`

const num = (m: any): number => {
  const v = (clean(m.description).match(/\d+(?:\.\d+)?/g) ?? []).map(Number)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN
}
/** O que uma pessoa marcaria no site: o item, no mesmo estado, com cada mod igual ou melhor. */
function manual(it: any): any {
  const quality = Number(/\d+/.exec(it.properties?.find((p: any) => /Qualidade/.test(p.name))?.values[0]?.[0] ?? '')?.[0] ?? 0)
  if (it.rarity === 'Normal') {
    return {
      status: { option: 'securable' },
      type: it.baseType,
      filters: {
        misc_filters: { filters: { corrupted: { option: it.corrupted ? 'true' : 'false' } } },
        type_filters: { filters: { rarity: { option: 'normal' }, ilvl: { min: Math.min(it.ilvl, 82) }, ...(quality > 20 ? { quality: { min: quality } } : {}) } },
        ...(it.sockets?.length > 1 ? { equipment_filters: { filters: { rune_sockets: { min: it.sockets.length } } } } : {})
      }
    }
  }
  const unique = it.rarity === 'Unique'
  const filters: any[] = []
  for (const m of [...(it.explicitMods ?? []), ...(it.enchantMods ?? [])]) {
    const v = num(m)
    if (!Number.isFinite(v) || /reduzid|menos/.test(m.description)) continue
    filters.push({ id: m.hash.replace(/^stat\.(desecrated|crafted|fractured)\./, 'explicit.').replace(/^stat\./, ''), value: { min: unique ? v : Math.floor(v * 0.92) } })
  }
  const skill = it.grantedSkills?.find((g: any) => g.hash)
  if (skill && unique) filters.push({ id: skill.hash.replace(/^stat\./, ''), value: { min: Number(/\d+/.exec(skill.values[0][0])?.[0]) } })
  return {
    status: { option: 'securable' },
    ...(unique ? { name: it.name, type: it.baseType } : { type: it.baseType }),
    stats: [{ type: 'and', filters }],
    filters: { misc_filters: { filters: { corrupted: { option: it.corrupted ? 'true' : 'false' } } }, type_filters: { filters: { rarity: { option: unique ? 'unique' : 'nonunique' } } } }
  }
}

const st = { option: 'securable' }
const and = (id: string, min: number, max?: number): any => [{ type: 'and', filters: [{ id, value: { min, max } }] }]
const cat = (rarity: string, c: string, min: number, max: number): any => ({ status: st, filters: { type_filters: { filters: { rarity: { option: rarity }, category: { option: c } } }, trade_filters: { filters: { price: { min, max, option: 'divine' } } } } })
const SETS: Record<string, any[]> = {
  grief: [18, 19, 20].map((l) => ({ status: st, stats: and('skill.radiance', l, l), filters: { misc_filters: { filters: { corrupted: { option: l === 19 ? 'true' : 'false' } } } } })),
  unicos: [cat('unique', 'armour.chest', 1, 5), cat('unique', 'accessory.amulet', 1, 5), cat('unique', 'weapon', 1, 5), cat('unique', 'accessory.belt', 1, 5)],
  armaduras: [cat('rare', 'armour.boots', 2, 6), cat('rare', 'armour.chest', 2, 6), cat('rare', 'armour.gloves', 2, 6)],
  brancos: [cat('normal', 'armour.chest', 1, 20), cat('normal', 'weapon.bow', 1, 20), cat('normal', 'accessory.ring', 1, 20)],
  armas: [cat('rare', 'weapon.bow', 2, 6), cat('rare', 'weapon.wand', 2, 6), cat('rare', 'accessory.ring', 2, 6), cat('rare', 'accessory.amulet', 2, 6)]
}

for (const q of SETS[process.argv[2] ?? 'grief']) {
  const pick = await site(q)
  const x = pick.items[4] ?? pick.items[0]
  if (!x) {
    console.log('sem amostra', pick.error)
    continue
  }
  const item = parseItemText(ptText(x.item))!
  let r = await client.search(item, league, toEx)
  for (let i = 0; r.kind === 'wait' && i < 3; i++) {
    await sleep((r.seconds + 1) * 1000)
    r = await client.search(item, league, toEx)
  }
  console.log(`\n== ${item.name} (${item.baseType})${item.corrupted ? ' corrompido' : ''} | anunciado por ${priceOf(x)}`)
  if (r.kind !== 'listings') console.log('   APP', JSON.stringify(r))
  else {
    const c = r.compared!
    console.log(`   APP: sugere ${r.suggested} ex, min ${r.min}, mediana ${r.median} | ${c.basis} ${r.total}${c.better ? `, melhores ${c.better.total} a partir de ${c.better.min}` : ''} | não lidos ${c.unread} | ${client.lastPrices.join(', ')}`)
    console.log('   LINK', r.url)
    console.log(`   ${c.features.map((f) => `${f.minor ? '~' : ''}${f.label}${/\d/.test(f.label) || f.value === null ? '' : ` ${f.value.toFixed(0)}`}`).join(' / ')}`)
  }
  // Janela ajustável: como ela abre (tem de dar o mesmo que o Ctrl+D); depois só o primeiro atributo, na mesma base e com qualquer corrupção.
  const { features } = client.describe(item)
  const basis = r.kind === 'listings' ? r.compared?.basis : undefined
  const rows = adjustRows(item, features, basis)
  const adjusted = async (name: string, search: { rows: typeof rows; sameBase: boolean; anyCorruption: boolean; oneMissing: boolean }): Promise<void> => {
    let a = await client.searchAdjusted(item, { id: 1, ...search }, league, toEx)
    for (let i = 0; a.kind === 'wait' && i < 3; i++) {
      await sleep((a.seconds + 1) * 1000)
      a = await client.searchAdjusted(item, { id: 1, ...search }, league, toEx)
    }
    console.log(`   JANELA (${name}):`, a.kind !== 'listings' ? JSON.stringify(a) : `${a.total} | ${a.rows!.map((l) => `${l.amount} ${l.currency} há ${listedAgo(l.indexed)}`).join(', ')}`)
  }
  await adjusted('como abre', { rows, sameBase: false, anyCorruption: false, oneMissing: startStep(item, features, basis).missing === 1 })
  await adjusted('só o 1º, mesma base', { rows: rows.map((l, i) => ({ ...l, on: i === 0 })), sameBase: true, anyCorruption: true, oneMissing: false })
  const m = await site(manual(x.item))
  // Todo anúncio desta busca também serviria para o app: nenhum pode ser mais barato que o mínimo dele.
  const cheap = m.items.map((y) => ({ y, ex: toEx(y.listing.price.amount, y.listing.price.currency) })).filter((c) => c.ex !== null && r.kind === 'listings' && r.min !== null && c.ex < r.min * 0.9)
  if (cheap.length) console.log(`   ALERTA: ${cheap.length} mais baratos no site`, cheap[0].ex, cheap[0].y.listing.indexed, clean(JSON.stringify([...(cheap[0].y.item.grantedSkills ?? []).map((g: any) => [g.hash, g.values[0][0]]), ...(cheap[0].y.item.explicitMods ?? []).map((e: any) => [e.hash, e.description])])))
  console.log(`   SITE (à parte): ${m.total}${m.error ? ` ${m.error}` : ''} | ${m.items.map(priceOf).join(', ')}`)
}
