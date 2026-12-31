/* Dados estáticos do site de trade (itens, moedas, stats), em inglês e português.
 * Servem para traduzir nomes do cliente em português e para reconhecer os mods. */

import { alignNames } from './alignNames'
import type { ParsedItem } from './itemText'

export interface TradeItemEntry {
  type: string
  name?: string
  text?: string
  flags?: { unique?: boolean }
}
export interface TradeItemsData {
  result: { id: string; label: string; entries: TradeItemEntry[] }[]
}
export interface TradeStaticData {
  result: { id: string; label: string | null; entries: { id: string; text: string }[] }[]
}
export interface TradeStatsData {
  result: { id: string; label: string; entries: { id: string; text: string; type: string; option?: unknown }[] }[]
}

export const normKey = (s: string): string =>
  s.toLowerCase().normalize('NFC').replace(/[’']/g, "'").replace(/\s+/g, ' ').trim()

/** Um nome nas duas línguas, com a grafia do site de trade. */
export interface NamePair {
  pt: string
  en: string
}

/**
 * Junta os nomes em português e inglês.
 * - Moedas, runas, fragmentos etc.: pelo id, que é igual nas duas línguas.
 * - Únicos: as listas vêm na mesma ordem nas duas línguas (conferido no diagnóstico),
 *   então o n-ésimo único em português é o n-ésimo em inglês.
 * - Bases e gemas também vêm na mesma ordem, mas às vezes faltam nomes em português (ver alignNames).
 */
export function namePairs(
  enItems: TradeItemsData,
  ptItems: TradeItemsData,
  enStatic: TradeStaticData,
  ptStatic: TradeStaticData
): NamePair[] {
  const pairs: NamePair[] = []
  const put = (pt: string | undefined, en: string | undefined): void => {
    if (pt && en) pairs.push({ pt, en })
  }

  const enById = new Map<string, string>()
  for (const g of enStatic.result) for (const e of g.entries) enById.set(e.id, e.text)
  for (const g of ptStatic.result) for (const e of g.entries) if (e.id !== 'sep') put(e.text, enById.get(e.id))

  for (const ptGroup of ptItems.result) {
    const enGroup = enItems.result.find((g) => g.id === ptGroup.id)
    if (!enGroup) continue
    const pu = ptGroup.entries.filter((e) => e.flags?.unique)
    const eu = enGroup.entries.filter((e) => e.flags?.unique)
    if (pu.length === eu.length) {
      pu.forEach((p, i) => {
        put(p.name, eu[i].name)
        put(p.type, eu[i].type)
      })
    }
    const pb = ptGroup.entries.filter((e) => !e.flags?.unique)
    const eb = enGroup.entries.filter((e) => !e.flags?.unique)
    const at = alignNames(eb.map((e) => e.type), pb.map((e) => e.type))
    at.forEach((n, i) => n !== null && put(pb[i].type, eb[n].type))
  }
  return pairs
}

/** Dicionário português → inglês, com as chaves normalizadas. */
export function buildTranslation(pairs: NamePair[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const { pt, en } of pairs) if (!map.has(normKey(pt))) map.set(normKey(pt), en)
  return map
}

/** Caminho contrário, para a tabela: nome em inglês (normalizado) → nome em português. */
export function portugueseNames(pairs: NamePair[]): Record<string, string> {
  const names = new Map<string, string>()
  for (const { pt, en } of pairs) if (!names.has(normKey(en))) names.set(normKey(en), pt)
  return Object.fromEntries(names)
}

/** Normaliza texto de mod: acentos em NFC, espaços especiais viram espaço comum. */
export function normLine(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[\u00a0\u202f\u2007\t]/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/\.$/, '')
    .trim()
}

/* "reduzido em 20%" é o mesmo stat de "aumentado em #%" com valor negativo. */
const NEGATIONS: [RegExp, string][] = [
  [/\breduzid([oa]s?)\b/i, 'aumentad$1'],
  [/\bmenos\b/i, 'mais'],
  [/\breduced\b/i, 'increased'],
  [/\bless\b/i, 'more'],
  [/\bslower\b/i, 'faster'],
  [/\bmais (?:lent[oa]s?|lentamente|devagar)\b/i, 'mais rápido'],
  // O trade também escreve alguns só como redução ("#% reduced Mana Cost of Skills").
  [/\baumentad([oa]s?)\b/i, 'reduzid$1'],
  [/\bincreased\b/i, 'reduced'],
  [/(\d+) fewer\b/i, '$1 additional'],
  [/^requer (\d+) inimigos a menos\b/i, 'Requer mais $1 inimigos'],
  [/^perde\b/i, 'ganha'],
  [/^perde\b/i, 'recupera'],
  [/^loses?\b/i, 'gain'],
  [/^loses?\b/i, 'recover']
]

/** Mods que o jogo escreve de outro jeito. Quase todos são de tábuas, que o trade só escreve no singular ("an additional Rare Chest"). */
const GAME_TEXTS: Record<string, string[]> = {
  stat_3552135623: ['#% to amount of Damage Prevented by Deflection', '#% à quantidade de dano evitado por deflexão'],
  stat_231864447: ['Map contains # additional Rare Chests', 'Mapa contém # baús raros adicionais'],
  stat_3963944561: [
    'The first # unearthed Runic Monsters will be Rare Monsters in Map',
    'Os primeiros # monstros rúnicos desenterrados serão monstros raros no mapa'
  ],
  stat_2734787892: [
    'Breach Hives in Map have # additional waves of Hiveborn Monsters',
    'Colmeias da Fenda no mapa têm # levas de monstros Nascidos da Colmeia adicionais'
  ],
  stat_3762913035: [
    'Unstable Breaches in Map spawn # additional Rare Monsters when Stabilised',
    'Fendas Instáveis no mapa geram # monstros raros adicionais quando estabilizadas'
  ],
  stat_4104094246: [
    'Unstable Breaches in Map take # additional seconds to collapse after timer is filled',
    'Fendas Instáveis no mapa levam # segundos a mais para colapsar após o cronômetro ser completado'
  ]
}
/** Explicação que só existe no texto do trade. */
const TRADE_NOTE = /\s*\((Gold Piles|Pilhas de ouro|Global)\)$/i

/** Singular e plural viram o mesmo texto: o trade escreve "# Charm Slot", e o item, "+2 Charm Slots". */
const singular = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/oes\b/g, 'ao')
    .replace(/([aeou])is\b/g, '$1l')
    .replace(/([a-z])s\b/g, '$1')
    .replace(/([aeiou])m\b/g, '$1')

export interface StatMatcher {
  id: string
  group: string
  regex: RegExp
  /** O mesmo, sem diferença entre singular e plural. */
  loose: () => RegExp
  /** Como o trade escreve, com # no lugar dos números. */
  text: string
  /** Stat "local" (ex.: precisão de uma arma), marcado com "(Local)" no texto do trade. */
  local: boolean
}

/** Locais só nas armas: precisão, velocidade de ataque e Golpe Aniquilador. Em luvas ou elmos, o mesmo texto é o stat global. */
const WEAPON_LOCAL = new Set(['stat_691932474', 'stat_210067635', 'stat_1574531783'])
const LOCAL_SUFFIX = /\s*\((local|Local)\)$/

const NUM = '([+-]?\\d+(?:[.,]\\d+)?)'

const templateRegex = (template: string): RegExp => {
  const pattern = template
    .split('#')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join(NUM)
    .replace(/\\\+\(\[\+-\]\?/g, '([+-]?') // "+#" no template
  return new RegExp(`^${pattern}$`, 'i')
}

/** Transforma "# to maximum Life" numa regex que reconhece "+128 to maximum Life". */
export function buildStatMatchers(stats: TradeStatsData, groups: string[]): StatMatcher[] {
  const out: StatMatcher[] = []
  for (const g of stats.result) {
    if (!groups.includes(g.id)) continue
    // O trade repete alguns stats na lista: o texto do jogo entra uma vez só.
    const others = new Map(Object.entries(GAME_TEXTS).map(([id, texts]) => [`${g.id}.${id}`, texts]))
    for (const e of g.entries) {
      if (e.option) continue
      const local = LOCAL_SUFFIX.test(e.text)
      const add = (text: string): void => {
        const plain = normLine(text.replace(LOCAL_SUFFIX, '').replace(TRADE_NOTE, ''))
        let loose: RegExp | undefined
        out.push({ id: e.id, group: g.id, regex: templateRegex(plain), loose: () => (loose ??= templateRegex(singular(plain))), text, local })
      }
      add(e.text)
      for (const text of others.get(e.id) ?? []) add(text)
      others.delete(e.id)
    }
  }
  return out
}

export interface MatchedMod {
  id: string
  group: string
  text: string
  value: number | null
  /** Faixa da rolagem, quando a cópia detalhada mostra: "+33(29-33)". */
  range?: [min: number, max: number]
  /** O trade conta quanto reduz: no custo, mais é melhor. */
  reduces?: boolean
  /** Mod que age no próprio item (defesa ou dano da peça). */
  local?: boolean
  /** Outros stats com o mesmo texto: só pelo texto não dá para saber qual é o do item. */
  alternatives?: string[]
}

const HEADER_GROUP: [RegExp, string][] = [
  [/impl[ií]cit/i, 'implicit'],
  [/(profanad|desecrat)/i, 'desecrated'],
  [/(fraturad|fractur)/i, 'fractured'],
  [/(encant|enchant|corrup|corromp)/i, 'enchant'],
  [/\b(runa|rune)/i, 'rune'],
  [/\b(criad|craft)/i, 'crafted']
]

const SUFFIX_GROUP: [RegExp, string][] = [
  [/^impl/i, 'implicit'],
  [/^run/i, 'rune'],
  [/^(enchant|encant)/i, 'enchant'],
  [/^(desecr|profan)/i, 'desecrated'],
  [/^(fractur|fratur)/i, 'fractured'],
  [/^(craft|cria|fabric)/i, 'crafted']
]

const GROUPS = ['explicit', 'implicit', 'desecrated', 'fractured', 'crafted', 'rune', 'enchant', 'skill']
/** Grupos em que ainda procurar quando o mod não está no grupo indicado pelo item. */
const FALLBACK: Record<string, string[]> = { desecrated: ['explicit'], fractured: ['explicit'], crafted: ['explicit'], explicit: ['enchant'] }
/** Na cópia detalhada, os mods sem número terminam com um aviso: "Grants Greater Arcana Affinity — Unscalable Value". */
const DASH_NOTE = /\s+[—–]\s.*$/
const GRANTS_SKILL = /^(Grants Skill|Concede Habilidade):/i
/** Faixa da rolagem na cópia detalhada: "(29-33)", "(25--25)" ou "(-40-+40)". */
const RANGE = /\(([+-]?\d+(?:[.,]\d+)?)-([+-]?\d+(?:[.,]\d+)?)\)/g
const toNum = (s: string): number => parseFloat(s.replace(',', '.'))
const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length

export interface ReadOptions {
  /** Arma ou armadura: prefere os stats da própria peça. */
  preferLocal?: boolean
  /** A peça é uma arma. Sem isto, vale o mesmo que preferLocal. */
  weapon?: boolean
}

/** Como ler os mods de um item. */
export const readOptions = (item: Pick<ParsedItem, 'hasLocalMods' | 'weapon'>): ReadOptions => ({ preferLocal: item.hasLocalMods, weapon: !!item.weapon })

/** Reconhece as linhas de mods do item e devolve o id do stat, o valor e a faixa da rolagem. */
export function matchMods(lines: string[], matchers: StatMatcher[], opts: ReadOptions = {}): MatchedMod[] {
  return readMods(lines, matchers, opts).mods
}

/** Como matchMods, mas também conta os mods da cópia detalhada que não foram reconhecidos. `fixed`: quantos deles não têm faixa de rolagem. `unreadImplicit`: há implícito que não foi reconhecido. */
export function readMods(lines: string[], matchers: StatMatcher[], opts: ReadOptions = {}): { mods: MatchedMod[]; unread: string[]; fixed: number; unreadImplicit: boolean } {
  const out: MatchedMod[] = []
  let fixed = 0
  let unreadImplicit = false
  const unread: string[] = []
  const byId = new Map<string, MatchedMod>()
  // Na cópia detalhada, "{ Modificador Implícito }" etc. diz o tipo das linhas seguintes.
  let headerGroup: string | null = null

  const clean = (raw: string): { line: string; ranges: [number, number][] } => {
    const ranges = [...raw.matchAll(RANGE)].map((m): [number, number] => [toNum(m[1]), toNum(m[2])])
    return { line: normLine(raw.replace(DASH_NOTE, '').replace(RANGE, '').replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1')), ranges }
  }

  const tryLine = (line: string, ranges: [number, number][], groups: string[], loose = false): boolean => {
    const candidates: [string, number][] = [[line, 1]]
    for (const [re, rep] of NEGATIONS) if (re.test(line)) candidates.push([line.replace(re, rep), -1])
    for (const group of groups) {
      for (const [candidate, sign] of candidates) {
        const text = loose ? singular(candidate) : candidate
        const regex = (m: StatMatcher): RegExp => (loose ? m.loose() : m.regex)
        // Mesmo texto pode existir como stat global e local; armas e armaduras usam o local.
        const hits = matchers.filter((m) => m.group === group && regex(m).test(text))
        // Aproximado, só serve se apontar para um atributo só.
        if (loose && new Set(hits.map((h) => h.id)).size > 1) continue
        const local = !!opts.preferLocal && (opts.weapon !== false || !hits.some((m) => m.local && WEAPON_LOCAL.has(m.id.slice(m.id.indexOf('.') + 1))))
        hits.sort((a, b) => Number(b.local === local) - Number(a.local === local))
        const m = hits[0]
        if (!m) continue
        const nums = regex(m).exec(text)!.slice(1).map(toNum).filter((n) => Number.isFinite(n))
        const value = nums.length ? sign * mean(nums) : null
        let range: [number, number] | undefined
        // Só vale quando cada número do mod tem a sua faixa.
        if (ranges.length && ranges.length === nums.length) {
          const ends = [sign * mean(ranges.map((r) => r[0])), sign * mean(ranges.map((r) => r[1]))]
          range = [Math.min(...ends), Math.max(...ends)]
        }
        const prev = byId.get(m.id)
        if (!prev) {
          const mod: MatchedMod = { id: m.id, group, text: line, value }
          if (range) mod.range = range
          if (m.local) mod.local = true
          if (/\breduced\b|\breduzid/i.test(m.text)) mod.reduces = true
          const same = [...new Set(hits.filter((h) => h.local === m.local && h.id !== m.id).map((h) => h.id))]
          if (same.length) mod.alternatives = same
          byId.set(m.id, mod)
          out.push(mod)
        } else if (prev.value !== null && value !== null) {
          // O mesmo stat em dois mods (prefixo + sufixo, ou cópia detalhada): soma.
          prev.value += value
          prev.range = prev.range && range ? [prev.range[0] + range[0], prev.range[1] + range[1]] : undefined
        }
        return true
      }
    }
    return false
  }

  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim()
    if (/^-{4,}$/.test(t)) {
      headerGroup = null
      continue
    }
    if (t.startsWith('{')) {
      // O nome do afixo entre aspas pode conter qualquer palavra ("da Runa").
      const header = t.replace(/["“”][^"“”]*["“”]/g, '')
      headerGroup = HEADER_GROUP.find(([re]) => re.test(header))?.[1] ?? 'explicit'
      continue
    }
    let { line, ranges } = clean(lines[i])
    let group = headerGroup ?? 'explicit'
    if (GRANTS_SKILL.test(line)) {
      tryLine(line.replace(/\s*\([^)]+\)$/, ''), [], ['skill'])
      continue
    }
    const suffix = /\s*\(([^)]+)\)$/.exec(line)
    if (suffix) {
      const found = SUFFIX_GROUP.find(([re]) => re.test(suffix[1]))
      if (!found) continue
      group = found[1]
      line = line.slice(0, suffix.index).trim()
    }
    if (!GROUPS.includes(group)) continue
    const groups = [group, ...(FALLBACK[group] ?? [])]
    if (tryLine(line, ranges, groups)) continue
    // Alguns mods ocupam duas linhas.
    const next = lines[i + 1]?.trim()
    if (next && !next.startsWith('{') && !/^-{4,}$/.test(next)) {
      const more = clean(next)
      if (tryLine(`${line} ${more.line.replace(/\s*\([^)]+\)$/, '')}`, [...ranges, ...more.ranges], groups)) {
        i++
        continue
      }
    }
    if (tryLine(line, ranges, groups, true)) continue
    if (headerGroup === 'implicit' && !line.startsWith('(')) unreadImplicit = true
    // Só os que contam no preço; texto explicativo do jogo vem entre parênteses.
    if (headerGroup && headerGroup !== 'implicit' && headerGroup !== 'rune' && !line.startsWith('(')) {
      unread.push(line)
      if (group === 'explicit' && !ranges.length) fixed++
    }
  }
  return { mods: out, unread, fixed, unreadImplicit }
}

/** Itens mágicos juntam afixos e base no nome ("Espada Mortuária do Caçador"): acha a base mais longa contida nele. */
export function findBaseType(name: string, bases: string[]): string | undefined {
  const n = normKey(name)
  let best: string | undefined
  for (const b of bases) {
    const k = normKey(b)
    if (k.length > (best ? normKey(best).length : 0) && (` ${n} `).includes(` ${k} `)) best = b
  }
  return best
}

/** Bases (não únicas) dos dados de itens do trade. */
export function baseTypes(items: TradeItemsData): string[] {
  return [...new Set(items.result.flatMap((g) => g.entries.filter((e) => !e.flags?.unique).map((e) => e.type)))]
}
