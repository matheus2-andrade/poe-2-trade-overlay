/* Dados estáticos do site de trade (itens, moedas, stats), em inglês e português.
 * Servem para traduzir nomes do cliente em português e para reconhecer os mods. */

import { alignNames } from './alignNames'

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
  [/\bless\b/i, 'more']
]

export interface StatMatcher {
  id: string
  group: string
  regex: RegExp
  /** Stat "local" (ex.: precisão de uma arma), marcado com "(Local)" no texto do trade. */
  local: boolean
}

const LOCAL_SUFFIX = /\s*\((local|Local)\)$/

const NUM = '([+-]?\\d+(?:[.,]\\d+)?)'

/** Transforma "# to maximum Life" numa regex que reconhece "+128 to maximum Life". */
export function buildStatMatchers(stats: TradeStatsData, groups: string[]): StatMatcher[] {
  const out: StatMatcher[] = []
  for (const g of stats.result) {
    if (!groups.includes(g.id)) continue
    for (const e of g.entries) {
      if (e.option || !e.text.includes('#')) continue
      // Alguns textos têm várias linhas; só usamos os de uma linha.
      if (e.text.includes('\n')) continue
      const local = LOCAL_SUFFIX.test(e.text)
      const pattern = normLine(e.text.replace(LOCAL_SUFFIX, ''))
        .split('#')
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join(NUM)
        .replace(/\\\+\(\[\+-\]\?/g, '([+-]?') // "+#" no template
      out.push({ id: e.id, group: g.id, regex: new RegExp(`^${pattern}$`, 'i'), local })
    }
  }
  return out
}

export interface MatchedMod {
  id: string
  group: string
  text: string
  value: number | null
}

const HEADER_GROUP: [RegExp, string][] = [
  [/impl[ií]cit/i, 'implicit'],
  [/(profanad|desecrat)/i, 'desecrated'],
  [/(fraturad|fractur)/i, 'fractured'],
  [/(runa|rune|encant|enchant|cria|craft)/i, 'other']
]

const SUFFIX_GROUP: [RegExp, string][] = [
  [/^impl/i, 'implicit'],
  [/^run/i, 'rune'],
  [/^(enchant|encant)/i, 'enchant'],
  [/^(desecr|profan)/i, 'desecrated'],
  [/^(fractur|fratur)/i, 'fractured'],
  [/^(craft|cria|fabric)/i, 'crafted']
]

/** Reconhece as linhas de mods do item e devolve o id do stat e o valor. */
export function matchMods(lines: string[], matchers: StatMatcher[], opts: { preferLocal?: boolean } = {}): MatchedMod[] {
  const out: MatchedMod[] = []
  const byId = new Map<string, MatchedMod>()
  // Na cópia detalhada, "{ Modificador Implícito }" etc. diz o tipo das linhas seguintes.
  let headerGroup: string | null = null
  for (const raw0 of lines) {
    const t = raw0.trim()
    if (/^-{4,}$/.test(t)) {
      headerGroup = null
      continue
    }
    if (t.startsWith('{')) {
      headerGroup = HEADER_GROUP.find(([re]) => re.test(t))?.[1] ?? 'explicit'
      continue
    }
    const raw = raw0.replace(/\(-?\d+(?:[.,]\d+)?--?\d+(?:[.,]\d+)?\)/g, '')
    let line = normLine(raw.replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1'))
    let group = headerGroup ?? 'explicit'
    const suffix = /\s*\(([^)]+)\)$/.exec(line)
    if (suffix) {
      const found = SUFFIX_GROUP.find(([re]) => re.test(suffix[1]))
      if (!found) continue
      group = found[1]
      line = line.slice(0, suffix.index).trim()
    }
    // Só procuramos explícitos, implícitos e profanados; runas e encantamentos pesam pouco no preço.
    if (!['explicit', 'implicit', 'desecrated', 'fractured'].includes(group)) continue
    const candidates: [string, number][] = [[line, 1]]
    for (const [re, rep] of NEGATIONS) if (re.test(line)) candidates.push([line.replace(re, rep), -1])
    let found = false
    for (const [text, sign] of candidates) {
      // Mesmo texto pode existir como stat global e local; armas e armaduras usam o local.
      const hits = matchers.filter((m) => m.group === group && m.regex.test(text))
      hits.sort((a, b) => Number(b.local === !!opts.preferLocal) - Number(a.local === !!opts.preferLocal))
      for (const m of hits) {
        const r = m.regex.exec(text)
        if (!r) continue
        const nums = r.slice(1).map((n) => parseFloat(n.replace(',', '.'))).filter((n) => Number.isFinite(n))
        const value = nums.length ? (sign * nums.reduce((a, b) => a + b, 0)) / nums.length : null
        const prev = byId.get(m.id)
        if (!prev) {
          const mod = { id: m.id, group, text: line, value }
          byId.set(m.id, mod)
          out.push(mod)
        } else if (prev.value !== null && value !== null) {
          // O mesmo stat em dois mods (prefixo + sufixo, ou cópia detalhada): soma.
          prev.value += value
        }
        found = true
        break
      }
      if (found) break
    }
  }
  return out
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
