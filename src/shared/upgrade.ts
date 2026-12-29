/* Busca de melhoria (janela do Ctrl+Alt+letra): o que manter do item, o que falta nele e quanto gastar.
 * Compara atributos, sem calcular o dano ou a defesa da build. */
import { modClass, type ModTable } from './craft'
import { rareFeatures, RES_PAIRS as R, type Feature } from './itemFeatures'
import type { ParsedItem } from './itemText'
import { readMods, readOptions, type MatchedMod, type StatMatcher } from './tradeData'
import { bound, buildFeatureQuery } from './tradeQuery'
import type { ListingRow, TradeResult } from './types'

export interface UpgradeRow {
  id: string
  label: string
  value: number | null
  /** Quanto menor, melhor: o limite é um máximo. */
  lowerBetter: boolean
  on: boolean
  limit: number | null
}

export interface UpgradeOption {
  id: string
  label: string
  /** Mínimo sugerido; null quando o atributo não tem número. */
  min: number | null
}

export interface UpgradeData {
  /** Na mesma ordem dos atributos do item. */
  rows: UpgradeRow[]
  missing: UpgradeOption[]
}

export interface UpgradeSearch {
  id: number
  rows: Pick<UpgradeRow, 'on' | 'limit'>[]
  add: { id: string; min: number | null }[]
  /** Em Exalted; null: sem limite. */
  budget: number | null
  /** Id do atributo que mais importa; null: do mais barato ao mais caro. */
  first: string | null
  anyCorruption: boolean
}

/** Uma diferença entre o anúncio e o item do jogador. */
export interface UpgradeChange {
  /** "new": só o anúncio tem; "lost": só o do jogador tem. */
  kind: 'changed' | 'new' | 'lost'
  text: string
  /** Quanto muda; null quando o atributo não tem número ou só um dos dois tem. */
  diff: number | null
  good: boolean
}

export interface UpgradeListing extends ListingRow {
  name: string
  /** Nível de personagem exigido. */
  level?: number
  corrupted?: boolean
  changes: UpgradeChange[]
}

export type UpgradeResult =
  | { kind: 'upgrades'; total: number; rows: UpgradeListing[]; url: string; /** Nenhum tinha tudo: a estes falta um dos atributos pedidos. */ oneMissing: boolean }
  | Extract<TradeResult, { kind: 'wait' | 'error' }>

const ALL_RES = 'stat_2901986750'
const ALL_ATTR = 'stat_1379411836'
/** Nos totais do preço estes vêm somados; para a build, falta uma resistência ou um atributo específico. */
const SINGLES: { id: string; label: string; from: string[]; minor: boolean }[] = [
  { id: 'pseudo.pseudo_total_fire_resistance', label: 'Resistência a fogo', from: ['stat_3372524247', ALL_RES, R.fireCold, R.fireLightning, R.fireChaos], minor: false },
  { id: 'pseudo.pseudo_total_cold_resistance', label: 'Resistência a frio', from: ['stat_4220027924', ALL_RES, R.fireCold, R.coldLightning, R.coldChaos], minor: false },
  { id: 'pseudo.pseudo_total_lightning_resistance', label: 'Resistência a dano elétrico', from: ['stat_1671376347', ALL_RES, R.coldLightning, R.fireLightning, R.lightningChaos], minor: false },
  { id: 'pseudo.pseudo_total_strength', label: 'Força', from: ['stat_4080418644', ALL_ATTR], minor: true },
  { id: 'pseudo.pseudo_total_dexterity', label: 'Destreza', from: ['stat_3261801346', ALL_ATTR], minor: true },
  { id: 'pseudo.pseudo_total_intelligence', label: 'Inteligência', from: ['stat_328541901', ALL_ATTR], minor: true }
]
const statNumber = (id: string): string => id.slice(id.indexOf('.') + 1)

/** "45% reduced Shock Duration on you" tem um stat próprio no site, com o número positivo: aí mais é melhor. */
export const orient = (features: Feature[]): Feature[] =>
  features.map((f) => (f.lowerBetter && (f.value ?? 0) > 0 && /\breduced\b|\bless\b|\breduzid|\bmenos\b/i.test(f.label) ? { ...f, lowerBetter: false } : f))

export function singles(mods: MatchedMod[]): Feature[] {
  return SINGLES.flatMap(({ id, label, from, minor }): Feature[] => {
    const value = mods.filter((m) => m.group !== 'skill' && from.includes(statNumber(m.id))).reduce((t, m) => t + (m.value ?? 0), 0)
    return value > 0 ? [{ id, kind: 'stat', label, value, minor }] : []
  })
}

/** Começa pedindo tudo que pesa no item, sem aceitar menos. A habilidade da base e as runas ficam a critério do jogador. */
export function upgradeRows(features: Feature[]): UpgradeRow[] {
  return features.map((f) => {
    const b = bound(f, { value: 0 })
    return { id: f.id, label: f.label, value: f.value, lowerBetter: !!f.lowerBetter, on: !f.minor && !f.addon && !f.id.startsWith('skill.'), limit: b?.min ?? b?.max ?? null }
  })
}

/** "+(5-8) to Strength" → "+6.5 to Strength". */
const rolled = (text: string): string => text.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_, a: string, b: string) => String((Number(a) + Number(b)) / 2))

/** O que este tipo de item pode ter e o do jogador não tem, com o melhor valor possível. Os que mais pesam vêm primeiro. */
export function missingFeatures(item: ParsedItem, own: StatMatcher[], english: StatMatcher[], table: ModTable): Feature[] {
  const rows = table.classes[modClass(item) ?? '']?.map((i) => table.mods[i][4]) ?? []
  const opts = readOptions(item)
  const mods = readMods(item.lines, own, opts).mods
  const has = new Set([...rareFeatures(item, mods), ...singles(mods)].flatMap((f) => [f.id, ...(f.alternatives ?? [])]))
  const found = new Map<string, Feature>()
  for (const text of rows) {
    const extra = readMods(rolled(text).split('\n'), english, opts).mods
    // Com os mods do item junto, para o que pesa pouco continuar marcado assim.
    for (const f of [...orient(rareFeatures(item, [...mods, ...extra])), ...singles(extra)]) {
      if (f.kind !== 'stat' || f.lowerBetter || has.has(f.id) || (f.value !== null && f.value <= 0)) continue
      const known = found.get(f.id)
      if (known && !(known.minor && !f.minor) && (known.value ?? 0) >= (f.value ?? 0)) continue
      const local = f.id.startsWith('pseudo.') ? undefined : own.find((m) => m.id === f.id)?.text
      found.set(f.id, { ...f, range: undefined, label: local?.split('\n')[0].replace(/\s*\(local\)$/i, '') ?? f.label })
    }
  }
  const rank = (f: Feature): number => (f.minor ? 2 : 0) + (f.id.startsWith('pseudo.') ? 0 : 1)
  return [...found.values()].sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label, 'pt-BR'))
}

/** Metade do melhor que existe: já ajuda e ainda aparece à venda. */
export const suggestedMin = (f: Feature): number | null => (f.value === null ? null : f.value < 1 ? Math.round(f.value * 5) / 10 : Math.max(1, Math.floor(f.value / 2)))

export function upgradeData(features: Feature[], missing: Feature[]): UpgradeData {
  return { rows: upgradeRows(features), missing: missing.map((f) => ({ id: f.id, label: f.label, min: suggestedMin(f) })) }
}

/** Os atributos pedidos, com os limites do jogador. */
export function wantedFeatures(features: Feature[], missing: Feature[], search: Pick<UpgradeSearch, 'rows' | 'add'>): Feature[] {
  const kept = features.flatMap((f, i): Feature[] => {
    const row = search.rows[i]
    if (!row?.on) return []
    return [{ ...f, minor: false, limits: row.limit === null ? {} : f.lowerBetter ? { max: row.limit } : { min: row.limit } }]
  })
  const added = search.add.flatMap((a): Feature[] => {
    const f = missing.find((m) => m.id === a.id)
    return f ? [{ ...f, minor: false, limits: a.min === null ? {} : { min: a.min } }] : []
  })
  return [...kept, ...added]
}

export function buildUpgradeQuery(
  item: ParsedItem,
  wanted: Feature[],
  search: Pick<UpgradeSearch, 'budget' | 'first' | 'anyCorruption'>,
  opts: { category?: string; missing?: number; recent?: boolean }
): Record<string, unknown> {
  // Quem compra uma melhoria quer poder mexer nela, mesmo que o item atual seja corrompido.
  const built = buildFeatureQuery({ ...item, corrupted: false }, wanted, { slack: { value: 0 }, ...opts, anyCorruption: search.anyCorruption })
  const query = built.query as { filters: { trade_filters?: { filters: Record<string, unknown> } } }
  // Sem dizer a moeda, o site converte tudo para Exalted; com ela, só mostra anúncios naquela moeda.
  if (search.budget !== null) query.filters.trade_filters = { filters: { ...query.filters.trade_filters?.filters, price: { max: search.budget } } }
  const first = wanted.find((f) => f.id === search.first && f.value !== null)
  const sort = first ? { [first.kind === 'stat' ? `stat.${first.id}` : first.id]: first.lowerBetter ? 'asc' : 'desc' } : { price: 'asc' }
  return { query, sort }
}

/** O item de um anúncio, como o site manda. */
export interface ListedItem {
  name?: string
  typeLine?: string
  baseType?: string
  corrupted?: boolean
  requirements?: { type?: number; values?: [string, number][] }[]
  extended?: Partial<Record<'dps' | 'pdps' | 'ar' | 'ev' | 'es', number>>
  implicitMods?: ListedMod[]
  explicitMods?: ListedMod[]
  fracturedMods?: ListedMod[]
  desecratedMods?: ListedMod[]
  craftedMods?: ListedMod[]
  enchantMods?: ListedMod[]
  runeMods?: ListedMod[]
}
type ListedMod = string | { description?: string }

const MOD_LISTS = [
  ['explicitMods', '{ Prefix Modifier }'],
  ['fracturedMods', '{ Fractured Modifier }'],
  ['desecratedMods', '{ Desecrated Modifier }'],
  ['craftedMods', '{ Crafted Modifier }'],
  ['implicitMods', '{ Implicit Modifier }'],
  ['enchantMods', '{ Enchant Modifier }'],
  ['runeMods', '{ Rune Modifier }']
] as const

const EQUIPMENT = [['dps', 'DPS'], ['pdps', 'DPS físico'], ['ar', 'Armadura'], ['ev', 'Evasão'], ['es', 'Escudo de energia']] as const

/** Os atributos de um anúncio, contados como os do item do jogador. */
export function listedFeatures(mine: ParsedItem, listed: ListedItem, matchers: StatMatcher[]): Feature[] {
  const lines = MOD_LISTS.flatMap(([key, header]) =>
    (listed[key] ?? []).flatMap((m) => {
      const text = typeof m === 'string' ? m : m.description
      return text ? [header, ...text.split('\n')] : []
    })
  )
  const x = listed.extended ?? {}
  // A arma ou a defesa só dizem quais mods já estão na propriedade; os números vêm prontos do site.
  const item: ParsedItem = {
    ...mine,
    lines,
    corrupted: false,
    uses: undefined,
    weapon: mine.weapon && { physical: 0, other: 0, speed: 1 },
    defences: x.ar || x.ev || x.es ? { ar: x.ar, ev: x.ev, es: x.es } : undefined
  }
  const { mods } = readMods(lines, matchers, readOptions(item))
  // Em varinhas, cajados e cetros o DPS de ataque não conta.
  const attacks = rareFeatures(mine, []).some((f) => f.id === 'dps')
  const equipment = EQUIPMENT.flatMap(([id, label]): Feature[] => {
    const value = x[id]
    return value && !((id === 'dps' || id === 'pdps') && !attacks) ? [{ id, kind: 'equipment', label, value }] : []
  })
  return [...equipment, ...orient(rareFeatures(item, mods)).filter((f) => f.kind === 'stat'), ...singles(mods)]
}

const show = (f: Feature): string => (/\d/.test(f.label) || f.value === null ? f.label : `${f.label} ${f.value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}`)

/** O que se ganha e o que se perde trocando. `wanted`: ids pedidos na busca, que vêm primeiro. */
export function compareItems(mine: Feature[], other: Feature[], wanted: string[]): UpgradeChange[] {
  const same = (a: Feature, b: Feature): boolean => a.id === b.id || !!a.alternatives?.includes(b.id) || !!b.alternatives?.includes(a.id)
  const counts = (f: Feature): boolean => !f.addon && !f.id.startsWith('skill.')
  // Resistência e atributo soltos só aparecem quando foram pedidos: senão repetem o total.
  const relevant = (f: Feature): boolean => counts(f) && (!SINGLES.some((s) => s.id === f.id) || wanted.includes(f.id))
  const list: { change: UpgradeChange; rank: number }[] = []
  const rank = (f: Feature): number => (wanted.includes(f.id) ? 0 : f.minor ? 2 : 1)
  for (const f of mine.filter(relevant)) {
    const o = other.find((x) => same(f, x))
    if (!o) {
      list.push({ rank: rank(f), change: { kind: 'lost', text: show(f), diff: null, good: !!f.lowerBetter && (f.value ?? 0) > 0 } })
      continue
    }
    const diff = f.value === null || o.value === null ? 0 : Math.round((o.value - f.value) * 10) / 10
    if (diff) list.push({ rank: rank(f), change: { kind: 'changed', text: show(o), diff, good: f.lowerBetter ? diff < 0 : diff > 0 } })
  }
  for (const o of other.filter(relevant)) {
    if (mine.some((f) => same(f, o))) continue
    list.push({ rank: rank(o), change: { kind: 'new', text: show(o), diff: null, good: !(o.lowerBetter && (o.value ?? 0) > 0) } })
  }
  return list.sort((a, b) => a.rank - b.rank).map((x) => x.change)
}
