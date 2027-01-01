/* Potencial de crafting: quanto custa pôr mais um mod no item, a chance de sair um que preste e quanto ele passaria a valer.
 * Só reprova ("não compensa") ou fica em dúvida. Aprovar depende de uma precisão que o preço dos raros ainda não tem. */
import { rareFeatures, tradeCategory, type Feature } from './itemFeatures'
import type { ParsedItem } from './itemText'
import { BY_ATTRIBUTE, POE2DB_PAGES } from './quick'
import { readMods, readOptions, type MatchedMod, type StatMatcher } from './tradeData'

export type Side = 'p' | 's'
/** [família, prefixo ou sufixo, nível, peso (0 = ninguém mediu), texto em inglês] */
export type ModRow = [family: string, side: Side, level: number, weight: number, text: string]
export interface ModTable {
  date: string
  mods: ModRow[]
  /** Página do poe2db (tipo de item) → posições em `mods`. */
  classes: Record<string, number[]>
}

/** [essência, troca um mod do raro (senão transforma o mágico em raro), lado, nível, texto em inglês do mod garantido] */
export type EssenceRow = [name: string, swap: boolean, side: Side, level: number, text: string]
export interface EssenceTable {
  date: string
  classes: Record<string, EssenceRow[]>
}

/** O jogo deixa 3 prefixos e 3 sufixos num raro; num mágico, 1 de cada. */
const RARE_SIDE = 3
/** Um mod de nível baixo não faz o preço de um bom: só conta quem chega a esta parte do melhor que pode sair. */
const GOOD = 0.75
/** Peso suposto, só na conta otimista, para um mod que ninguém mediu: o valor mais comum entre os medianos. */
const UNMEASURED = 500
/** Quanto o preço do item pronto pode estar abaixo do real. Na medição de 25/12, metade dos raros saiu por menos da metade. */
const PRICE_DOUBT = 2

export interface Orb {
  name: string
  minLevel: number
  /** Presságio que limita o lado, usado junto. */
  omen?: string
  side?: Side
}

const TIERS: [prefix: string, minLevel: number][] = [['', 0], ['Greater ', 35], ['Perfect ', 50]]

/** Os orbs que acrescentam um mod a este item. */
export function orbsFor(rarity: ParsedItem['rarity'], open: Record<Side, number>): Orb[] {
  const base = rarity === 'Magic' ? 'Regal Orb' : 'Exalted Orb'
  const plain = TIERS.map(([p, minLevel]): Orb => ({ name: p + base, minLevel }))
  // Com um lado só livre, o presságio não muda nada. Num mágico não há presságio de Exalted.
  if (rarity === 'Magic' || !open.p || !open.s) return plain
  const omens: [string, Side][] = [['Omen of Sinistral Exaltation', 'p'], ['Omen of Dextral Exaltation', 's']]
  return [...plain, ...omens.flatMap(([omen, side]) => plain.map((o) => ({ ...o, omen, side })))]
}

interface Outcome {
  side: Side
  family: string
  level: number
  weight: number
  /** Chega perto do melhor mod do grupo. */
  good: boolean
}

/** Mods que mexem no mesmo atributo do preço: as três resistências elementais, por exemplo, são um grupo. */
export interface Target {
  key: string
  label: string
  outcomes: Outcome[]
  /** O item como ficaria com o mais fraco dos mods bons do grupo. */
  features: Feature[]
}

export type BlockReason = 'state' | 'unidentified' | 'rarity' | 'class' | 'weights' | 'headers' | 'full' | 'useless'

export interface CraftPlan {
  open: Record<Side, number>
  /** Tudo que pode sair, inclusive o que não muda o preço. */
  pool: Outcome[]
  targets: Target[]
  orbs: Orb[]
}

/** Atributos sozinhos não valorizam a peça, mesmo com a Força somando vida no total do trade. */
const ATTRIBUTES = new Set(['stat_4080418644', 'stat_3261801346', 'stat_328541901', 'stat_1379411836'])

const PREFIX = /prefix/i
const SUFFIX = /suffix|sufixo/i
export const HIDDEN = /^(Desecrated (Prefix|Suffix)|(Prefixo|Sufixo) Profanado)/i

interface Affix {
  side: Side
  lines: string[]
  fractured: boolean
}

/** Os prefixos e sufixos da cópia, pelos cabeçalhos "{ Modificador de Prefixo … }". */
export function readAffixes(lines: string[]): Affix[] {
  const out: Affix[] = []
  let current: Affix | null = null
  for (const l of lines) {
    if (/^-{4,}$/.test(l)) current = null
    else if (l.startsWith('{')) {
      // O nome do afixo entre aspas pode conter qualquer palavra.
      const header = l.replace(/["“”][^"“”]*["“”]/g, '')
      const side = PREFIX.test(header) ? 'p' : SUFFIX.test(header) ? 's' : null
      current = side && { side, lines: [], fractured: /fractur|fratur/i.test(header) }
      if (current) out.push(current)
    } else if (current) current.lines.push(l)
    else if (HIDDEN.test(l)) out.push({ side: PREFIX.test(l) ? 'p' : 's', lines: [], fractured: false })
  }
  return out
}

/** A página do poe2db com os mods deste item. */
export function modClass(item: ParsedItem): string | undefined {
  const category = tradeCategory(item.itemClass)
  const d = item.defences ?? {}
  // Na 1.0 os escudos viraram três tipos, cada um com a sua defesa.
  if (category === 'armour.shield') return d.es ? 'Crest_Shields' : d.ev ? 'Targes' : 'Tower_Shields'
  const page = category && POE2DB_PAGES[category]
  if (!page) return undefined
  return BY_ATTRIBUTE.has(category) ? `${page}${d.ar ? '_str' : ''}${d.ev ? '_dex' : ''}${d.es ? '_int' : ''}` : page
}

/** "+(5-8) to Strength" → "+6 to Strength": o meio da faixa. */
const rolled = (text: string): string =>
  text.replace(/\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g, (_, a: string, b: string) => {
    const mid = (Number(a) + Number(b)) / 2
    return a.includes('.') || b.includes('.') ? mid.toFixed(2) : String(Math.floor(mid))
  })

const INC_DEFENCE = /^(\d+)% increased ((?:Armour|Evasion(?: Rating)?|Energy Shield)(?:(?:, | and )(?:Armour|Evasion(?: Rating)?|Energy Shield))*)$/
const FLAT_DEFENCE = /^\+(\d+) to (?:maximum )?(Armour|Evasion Rating|Energy Shield)$/
const FLAT_DAMAGE = /^Adds (\d+) to (\d+) (Physical|Fire|Cold|Lightning|Chaos) damage$/i
const INC_PHYSICAL = /^(\d+)% increased Physical Damage$/
const INC_SPEED = /^(\d+)% increased Attack Speed$/

export interface Local {
  inc: Partial<Record<'ar' | 'ev' | 'es' | 'physical' | 'speed', number>>
  flat: Partial<Record<'ar' | 'ev' | 'es' | 'physical' | 'other', number>>
}
const defenceKeys = (names: string): ('ar' | 'ev' | 'es')[] => [
  ...(/Armour/.test(names) ? (['ar'] as const) : []),
  ...(/Evasion/.test(names) ? (['ev'] as const) : []),
  ...(/Energy Shield/.test(names) ? (['es'] as const) : [])
]

/** O que um mod muda nas propriedades da própria peça. */
export function localEffect(lines: string[]): Local {
  const out: Local = { inc: {}, flat: {} }
  for (const l of lines) {
    let m = INC_DEFENCE.exec(l)
    if (m) for (const k of defenceKeys(m[2])) out.inc[k] = Number(m[1])
    if ((m = FLAT_DEFENCE.exec(l))) out.flat[defenceKeys(m[2])[0]] = Number(m[1])
    if ((m = INC_PHYSICAL.exec(l))) out.inc.physical = Number(m[1])
    if ((m = INC_SPEED.exec(l))) out.inc.speed = Number(m[1])
    if ((m = FLAT_DAMAGE.exec(l))) out.flat[/physical/i.test(m[3]) ? 'physical' : 'other'] = (Number(m[1]) + Number(m[2])) / 2
  }
  return out
}

const statNumber = (id: string): string => id.slice(id.indexOf('.') + 1)

/** O item com o efeito do mod novo nas defesas ou no dano. `has`: os aumentos em % que ele já tem. */
export function withLocal(item: ParsedItem, add: Local, has: Local['inc']): ParsedItem {
  const quality = 1 + (item.quality ?? 0) / 100
  const grow = (value: number, k: 'ar' | 'ev' | 'es' | 'physical' | 'speed', flat = 0, q = quality): number => {
    const inc = 1 + (has[k] ?? 0) / 100
    return (value / inc / q + flat) * (inc + (add.inc[k] ?? 0) / 100) * q
  }
  const d = item.defences
  const defences = d && {
    ...(d.ar ? { ar: grow(d.ar, 'ar', add.flat.ar) } : {}),
    ...(d.ev ? { ev: grow(d.ev, 'ev', add.flat.ev) } : {}),
    ...(d.es ? { es: grow(d.es, 'es', add.flat.es) } : {})
  }
  const w = item.weapon
  const weapon = w && {
    physical: grow(w.physical, 'physical', add.flat.physical),
    other: w.other + (add.flat.other ?? 0),
    speed: grow(w.speed, 'speed', 0, 1)
  }
  return { ...item, defences, weapon }
}

/** Junta o mod novo aos do item: o mesmo stat soma. */
export function withMods(mods: MatchedMod[], added: MatchedMod[]): MatchedMod[] {
  const out = mods.map((m) => ({ ...m }))
  for (const a of added) {
    const same = out.find((m) => m.id === a.id)
    if (same && same.value !== null && a.value !== null) same.value += a.value
    else out.push(a)
  }
  return out
}

const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0)

const isTotal = (f: Feature): boolean => f.kind === 'equipment' || f.id.startsWith('pseudo.')

/** Nome do grupo na língua do jogador: "DPS físico", "Vida total + Escudo de energia" ou o texto do mod sem os números. */
function nameOf(better: Feature[], text: string, own: StatMatcher[]): string {
  const totals = better.filter((f) => isTotal(f) && !(f.id === 'dps' && better.some((g) => g.id === 'pdps')))
  if (totals.length) return totals.map((f) => f.label).join(' + ')
  const local = own.find((m) => m.id === better[0].id)?.text
  return (local ?? text.replace(/\([^)]*\)|\d+(\.\d+)?/g, '#')).split('\n')[0].replace(/\s*\(local\)$/i, '')
}

interface ReadRow {
  row: ModRow
  lines: string[]
  mods: MatchedMod[]
}

/** O item lido para as contas: o que ele já tem e o que ainda cabe. */
export interface CraftItem {
  item: ParsedItem
  own: StatMatcher[]
  english: StatMatcher[]
  rows: ReadRow[]
  affixes: (Affix & { mods: MatchedMod[]; local: Local })[]
  open: Record<Side, number>
  /** Famílias de mods que o item já tem. */
  taken: Set<string>
  has: Local['inc']
  mods: MatchedMod[]
  before: Map<string, Feature>
}

const signature = (mods: MatchedMod[]): string => mods.map((m) => statNumber(m.id)).sort().join()

/** Lê o item, ou diz por que não dá para avaliar. */
export function readCraft(item: ParsedItem, own: StatMatcher[], english: StatMatcher[], table: ModTable): CraftItem | BlockReason {
  if (item.corrupted || item.mirrored || item.sanctified) return 'state'
  if (item.unidentified) return 'unidentified'
  if (item.rarity !== 'Rare' && item.rarity !== 'Magic') return 'rarity'
  const rows = table.classes[modClass(item) ?? '']?.map((i) => table.mods[i])
  if (!rows || !item.itemLevel) return 'class'
  if (!rows.some((r) => r[3])) return 'weights'
  const affixes = readAffixes(item.lines)
  if (!affixes.length) return 'headers'
  const used = (side: Side): number => affixes.filter((a) => a.side === side).length
  const open = { p: Math.max(0, RARE_SIDE - used('p')), s: Math.max(0, RARE_SIDE - used('s')) }

  const opts = readOptions(item)
  const read = rows.map((r): ReadRow => {
    const lines = rolled(r[4]).split('\n')
    return { row: r, lines, mods: readMods(lines, english, opts).mods }
  })
  // O item não aceita dois mods da mesma família.
  const taken = new Set<string>()
  const has: Local['inc'] = {}
  const known: CraftItem['affixes'] = []
  for (const a of affixes) {
    const mods = readMods(a.lines, own, opts).mods
    const entry = { ...a, mods, local: { inc: {}, flat: {} } as Local }
    known.push(entry)
    const s = signature(mods)
    if (!s) continue
    for (const r of read) if (r.row[1] === a.side && signature(r.mods) === s) taken.add(r.row[0])
    // O texto do item está na língua do jogador; o efeito, só na tabela em inglês. O stat é o mesmo nas duas.
    const twin = read.find((r) => signature(r.mods) === s)
    if (!twin) continue
    entry.local = localEffect(twin.lines)
    for (const [k, v] of Object.entries(localEffect(twin.lines).inc) as [keyof Local['inc'], number][]) {
      const m = mods[twin.lines.findIndex((l) => localEffect([l]).inc[k] === v)]
      has[k] = (has[k] ?? 0) + (m?.value ?? 0)
    }
  }

  const mods = readMods(item.lines, own, opts).mods
  const before = new Map(rareFeatures(item, mods).map((f) => [f.id, f]))
  return { item, own, english, rows: read, affixes: known, open, taken, has, mods, before }
}

/** O que ficou melhor e pesa no preço. */
const improved = (features: Feature[], before: Map<string, Feature>): Feature[] =>
  features.filter((f) => !f.minor && !f.lowerBetter && (f.value === null ? !before.has(f.id) : f.value > (before.get(f.id)?.value ?? 0)))

const onlyAttributes = (mods: MatchedMod[]): boolean => mods.length > 0 && mods.every((m) => ATTRIBUTES.has(statNumber(m.id)))

/** O que dá para acrescentar a este item com um orb, ou por que não dá para avaliar. */
export function planCraft(item: ParsedItem, own: StatMatcher[], english: StatMatcher[], table: ModTable): CraftPlan | BlockReason {
  const c = readCraft(item, own, english, table)
  return typeof c === 'string' ? c : planOrbs(c)
}

export function planOrbs({ item, own, rows, open, taken, has, mods, before }: CraftItem): CraftPlan | 'full' | 'useless' {
  if (!open.p && !open.s) return 'full'
  const pool: Outcome[] = []
  const groups = new Map<string, { label: string; list: { outcome: Outcome; gain: number; features: Feature[] }[] }>()
  for (const r of rows) {
    const [family, side, level, weight, text] = r.row
    if (!open[side] || level > item.itemLevel! || taken.has(family)) continue
    const outcome: Outcome = { side, family, level, weight, good: false }
    pool.push(outcome)
    if (onlyAttributes(r.mods)) continue
    const features = rareFeatures(withLocal(item, localEffect(r.lines), has), withMods(mods, r.mods))
    const better = improved(features, before)
    if (!better.length) continue
    const main = better[0]
    const key = `${side} ${better.map((f) => f.id).sort().join()}`
    const group = groups.get(key) ?? { label: nameOf(better, text, own), list: [] }
    group.list.push({ outcome, gain: (main.value ?? 1) - (before.get(main.id)?.value ?? 0), features })
    groups.set(key, group)
  }
  const targets = [...groups].map(([key, { label, list }]): Target => {
    const best = Math.max(...list.map((x) => x.gain))
    const good = list.filter((x) => x.gain >= best * GOOD)
    for (const x of good) x.outcome.good = true
    return { key, label, outcomes: list.map((x) => x.outcome), features: good.reduce((a, b) => (b.gain < a.gain ? b : a)).features }
  })
  return targets.length ? { open, pool, targets, orbs: orbsFor(item.rarity, open) } : 'useless'
}

/**
 * Chance de cada resultado com um orb. O nível mínimo corta os mods fracos, mas toda família mantém pelo menos o seu melhor.
 * `guess`: peso para os mods que ninguém mediu.
 */
function chances(plan: CraftPlan, orb: Orb, guess: number): Map<Outcome, number> {
  const families = new Map<string, Outcome[]>()
  for (const o of plan.pool) {
    if (orb.side && o.side !== orb.side) continue
    const key = `${o.side}${o.family}`
    families.set(key, [...(families.get(key) ?? []), o])
  }
  const eligible = [...families.values()].flatMap((list) => {
    const ok = list.filter((o) => o.level >= orb.minLevel)
    const top = Math.max(...list.map((o) => o.level))
    return ok.length ? ok : list.filter((o) => o.level === top)
  })
  const total = sum(eligible.map((o) => o.weight || guess))
  return new Map(eligible.map((o) => [o, total ? (o.weight || guess) / total : 0]))
}

/** Quantos grupos cabem no limite de buscas do trade. */
export const MAX_TARGETS = 5

/**
 * Os grupos que valem uma busca: os três que mais saem e os dois mais raros,
 * porque os mods mais caros costumam ser justamente os que quase nunca saem.
 */
export function targetsToPrice(plan: CraftPlan): Target[] {
  const orb = plan.orbs[2]
  const p = chances(plan, orb, UNMEASURED)
  const weight = (t: Target): number => sum(t.outcomes.filter((o) => o.good).map((o) => p.get(o) ?? 0))
  const byChance = [...plan.targets].sort((a, b) => weight(b) - weight(a))
  if (byChance.length <= MAX_TARGETS) return byChance
  return [...byChance.slice(0, MAX_TARGETS - 2), ...byChance.slice(-2)]
}

export interface PricedTarget {
  key: string
  /** Em Exalted; null: anúncios de menos para confiar. */
  price: number | null
  /** Anúncios que chegam para reprovar, mas não para mostrar o valor: com poucos, ele costuma sair alto demais. */
  few?: boolean
}

export interface CraftChoice {
  orb: Orb
  /** Orb e presságio, em Exalted. */
  cost: number
  /** Chance de sair um mod bom de um dos grupos que aumentam o preço. */
  chance: number
  /** "no": nem na conta otimista se paga. "unsure": o app não garante nem que sim nem que não. */
  verdict: 'no' | 'unsure'
}

export interface CraftResult {
  /** "no" só quando nenhum orb compensa. */
  verdict: 'no' | 'unsure'
  /** Quanto o item vale agora, em Exalted. */
  now: number | null
  /** Um por tipo de orb (comum, maior, perfeito), com o presságio quando ele melhora a conta. */
  choices: CraftChoice[]
  /** Quanto passaria a valer com cada mod bom, do mais caro ao mais barato. A chance é a do orb que mais ajuda. */
  after: { label: string; price: number; chance: number; few: boolean }[]
  /** Grupos buscados sem anúncios suficientes. */
  unlisted: string[]
  /** Faltou preço para a maior parte do que pode sair: não dá nem para reprovar. */
  thin: boolean
  /** Espaços que ainda sobram depois deste mod. */
  left: number
  /** Famílias de mods cuja chance ninguém mediu. */
  unmeasured: number
  /** Data da tabela de chances. */
  tableDate: string
}

/** Junta chance, custo e preço. `cost`: preço em Exalted de um orb ou presságio pelo nome em inglês. */
export function evaluate(plan: CraftPlan, now: number | null, priced: PricedTarget[], cost: (name: string) => number | null, tableDate: string): CraftResult {
  const price = new Map(priced.map((p) => [p.key, p.price]))
  const few = new Set(priced.filter((p) => p.few).map((p) => p.key))
  const known = plan.targets.filter((t) => typeof price.get(t.key) === 'number')
  const lift = (t: Target): number => Math.max(0, price.get(t.key)! - (now ?? 0))
  // Um grupo sem preço conta, na conta otimista, como o melhor dos que têm.
  const topLift = Math.max(0, ...known.map(lift))

  const options = plan.orbs.flatMap((orb) => {
    const parts = [cost(orb.name), orb.omen ? cost(orb.omen) : 0]
    if (parts.some((c) => c === null)) return []
    const total = sum(parts as number[])
    // Um mod que ninguém mediu fica fora da conta seca e entra na otimista.
    const p = chances(plan, orb, 0)
    const guess = chances(plan, orb, UNMEASURED)
    const good = (t: Target): number => sum(t.outcomes.filter((o) => o.good).map((o) => p.get(o) ?? 0))
    const any = (t: Target): number => sum(t.outcomes.map((o) => guess.get(o) ?? 0))
    const all = sum(plan.targets.map(any))
    return [
      {
        orb,
        cost: total,
        good,
        chance: sum(known.filter((t) => lift(t) > 0).map(good)),
        net: sum(known.map((t) => good(t) * lift(t))) - total,
        // O preço do item pronto pode estar subestimado, e qualquer mod útil conta como bom.
        hopeful: sum(plan.targets.map((t) => any(t) * (known.includes(t) ? lift(t) : topLift))) * PRICE_DOUBT - total,
        covered: all ? sum(known.map(any)) / all : 0
      }
    ]
  })
  const best = options.length ? options.reduce((a, b) => (b.net > a.net ? b : a)) : null
  const thin = now === null || !best || best.covered < 0.5
  const choices = TIERS.flatMap(([, minLevel]): CraftChoice[] => {
    const same = options.filter((o) => o.orb.minLevel === minLevel)
    if (!same.length) return []
    const { orb, cost, chance } = same.reduce((a, b) => (b.net > a.net ? b : a))
    return [{ orb, cost, chance, verdict: !thin && same.every((o) => o.hopeful <= 0) ? 'no' : 'unsure' }]
  })
  return {
    // Sem o preço de algum orb, falta uma das contas: não reprova o item inteiro.
    verdict: choices.length === TIERS.length && choices.every((c) => c.verdict === 'no') ? 'no' : 'unsure',
    now,
    choices,
    after: known
      .filter((t) => lift(t) > 0)
      .map((t) => ({ label: t.label, price: price.get(t.key)!, chance: Math.max(0, ...options.map((o) => o.good(t))), few: few.has(t.key) }))
      .sort((a, b) => b.price - a.price),
    unlisted: plan.targets.filter((t) => price.get(t.key) === null).map((t) => t.label),
    thin,
    left: plan.open.p + plan.open.s - 1,
    unmeasured: new Set(plan.pool.filter((o) => !o.weight).map((o) => o.family)).size,
    tableDate
  }
}

/** Quantas essências cabem no limite de buscas do trade e na etiqueta: menos quando os orbs também entram. */
export const maxEssences = (withOrbs: boolean): number => (withOrbs ? 2 : 3)

export interface EssencePlan {
  /** A mais forte; se a menor e a comum dão o mesmo mod mais fraco, elas só entram pelo preço. */
  name: string
  cost: number
  /** O preço da mais barata que mexe no mesmo atributo: nem ela pode se pagar para o app reprovar. */
  cheapest: number
  features: Feature[]
  /** Só nas que trocam um mod do raro: quantos dos que podem sair fazem o preço do item. */
  loses?: { matter: number; total: number }
}

const negative = (l: Local): Local => {
  const flip = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, -v])) as T
  return { inc: flip(l.inc), flat: flip(l.flat) }
}

/** O item sem um dos afixos dele. */
function without(c: CraftItem, a: CraftItem['affixes'][number]): { item: ParsedItem; mods: MatchedMod[]; has: Local['inc'] } {
  const mods = withMods(c.mods, a.mods.map((m) => ({ ...m, value: m.value === null ? null : -m.value }))).filter((m) => !a.mods.some((x) => x.id === m.id) || (m.value ?? 0) > 0)
  const has = { ...c.has }
  for (const [k, v] of Object.entries(a.local.inc) as [keyof Local['inc'], number][]) has[k] = Math.max(0, (has[k] ?? 0) - v)
  return { item: withLocal(c.item, negative(a.local), c.has), mods, has }
}

/** Sem este afixo o preço muda? O que o app não leu conta como importante. */
function matters(c: CraftItem, a: CraftItem['affixes'][number]): boolean {
  if (!a.mods.length) return true
  if (onlyAttributes(a.mods)) return false
  const left = without(c, a)
  const after = new Map(rareFeatures(left.item, left.mods).map((f) => [f.id, f]))
  return [...c.before.values()].some((f) => !f.minor && (f.value === null ? !after.has(f.id) : (after.get(f.id)?.value ?? 0) < f.value))
}

/** Aumento em % das defesas da peça: cada peça tem o seu texto, mas é uma família só. */
const isDefence = (l: Local): boolean => (['ar', 'ev', 'es'] as const).some((k) => l.inc[k])

/**
 * As essências que podem valorizar o item, das mais caras às mais baratas: as mais caras são as que o mercado mais procura.
 * As menores, comuns e maiores transformam o mágico em raro sem tirar nada; as perfeitas e corrompidas tiram um mod do raro ao acaso.
 */
export function planEssences(c: CraftItem, table: EssenceTable, cost: (name: string) => number | null): EssencePlan[] {
  const page = modClass(c.item) ?? ''
  const rows = table.classes[page] ?? table.classes[page.replace(/(_(str|dex|int))+$/, '')] ?? []
  const swap = c.item.rarity === 'Rare'
  const opts = readOptions(c.item)
  const important = new Map(c.affixes.map((a) => [a, swap && matters(c, a)]))
  const groups = new Map<string, { gain: number; plan: EssencePlan }[]>()
  for (const [name, swaps, side, level, text] of rows) {
    const price = cost(name)
    if (swaps !== swap || price === null || level > c.item.itemLevel!) continue
    const lines = rolled(text).split('\n')
    const mods = readMods(lines, c.english, opts).mods
    const local = localEffect(lines)
    if (onlyAttributes(mods)) continue
    // O item não aceita dois mods da mesma família.
    const s = signature(mods)
    const family = s && c.rows.find((r) => r.row[1] === side && signature(r.mods) === s)?.row[0]
    if ((family && c.taken.has(family)) || c.affixes.some((a) => (s && signature(a.mods) === s) || (isDefence(local) && isDefence(a.local) && a.lines.length === 1))) continue

    let base = { item: c.item, mods: c.mods, has: c.has }
    let loses: EssencePlan['loses']
    if (swap) {
      // Com o lado cheio, o mod que sai é dele; senão, qualquer um. O fraturado nunca sai.
      const out = c.affixes.filter((a) => !a.fractured && (c.open[side] || a.side === side))
      if (!out.length) continue
      loses = { matter: out.filter((a) => important.get(a)).length, total: out.length }
      // O preço é o do melhor caso: sai um mod que não importa. Se todos importam, é um teto que o item não alcança.
      const spare = out.find((a) => !important.get(a))
      if (spare) base = without(c, spare)
    }
    const features = rareFeatures(withLocal(base.item, local, base.has), withMods(base.mods, mods))
    const better = improved(features, c.before)
    if (!better.length) continue
    const key = `${side} ${better.map((f) => f.id).sort().join()}`
    const gain = (better[0].value ?? 1) - (c.before.get(better[0].id)?.value ?? 0)
    groups.set(key, [...(groups.get(key) ?? []), { gain, plan: { name, cost: price, cheapest: price, features, loses } }])
  }
  return [...groups.values()]
    .map((list) => {
      const top = Math.max(...list.map((x) => x.gain))
      // Três essências de resistência dão o mesmo ganho: fica a mais barata delas.
      const best = list.filter((x) => x.gain >= top * 0.99).reduce((a, b) => (b.plan.cost < a.plan.cost ? b : a)).plan
      return { ...best, cheapest: Math.min(...list.map((x) => x.plan.cost)) }
    })
    .sort((a, b) => b.cost - a.cost)
}

export interface EssenceChoice {
  name: string
  cost: number
  /** Quanto o item passaria a valer, em Exalted, no melhor caso. null: anúncios de menos. */
  price: number | null
  /** Anúncios que chegam para reprovar, mas não para mostrar o valor. */
  few: boolean
  /** O preço é alto demais para um mod garantido que qualquer um pode comprar: não dá para mostrar como se fosse certo. */
  doubtful: boolean
  loses?: EssencePlan['loses']
  verdict: 'no' | 'unsure'
}

/**
 * A essência é garantida: se o item pronto valesse tantas vezes o que se gasta nele, todos fariam o mesmo.
 * Acima disto, os anúncios são de itens bem melhores que o seu. No teste de 30/12, um peitoral de 4 ex "chegava" a 15 div com uma essência de 3 ex.
 */
const TOO_GOOD = 5

/** Reprova só quando nem o dobro do ganho, no melhor caso, paga a essência mais barata daquele atributo. */
export function judgeEssence(p: EssencePlan, now: number | null, price: number | null, few = false): EssenceChoice {
  const no = now !== null && price !== null && Math.max(0, price - now) * PRICE_DOUBT <= p.cheapest
  const doubtful = !few && now !== null && price !== null && price > (now + p.cost) * TOO_GOOD
  return { name: p.name, cost: p.cost, price, few, doubtful, loses: p.loses, verdict: no ? 'no' : 'unsure' }
}

export interface EssenceResult {
  /** Ainda buscando preços. */
  working: boolean
  /** Quanto o item vale agora, em Exalted. */
  now: number | null
  choices: EssenceChoice[]
  /** Essências que servem no item e ficaram sem busca. */
  skipped: number
  /** O limite do trade não deixou terminar. */
  wait?: number
}

/** A seção de crafting da etiqueta de preço. */
export interface CraftSection {
  /** Nomes dos orbs na língua do jogador, pelo nome em inglês. */
  names: Record<string, string>
  state:
    | { kind: 'working'; done: number; total: number }
    | { kind: 'blocked'; reason: BlockReason }
    /** O limite de buscas do trade não deixou terminar. */
    | { kind: 'wait'; seconds: number }
    /** `orbs`: a conta dos orbs, ou por que eles não servem. */
    | { kind: 'done'; orbs: CraftResult | 'full' | 'useless'; essences: EssenceResult }
}
