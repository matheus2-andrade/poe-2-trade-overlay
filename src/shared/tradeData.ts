/* Dados estáticos do site de trade (itens, moedas, stats), em inglês e português.
 * Servem para traduzir nomes do cliente em português e para reconhecer os mods. */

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

/**
 * Monta o dicionário português → inglês.
 * - Moedas, runas, fragmentos etc.: pelo id, que é igual nas duas línguas.
 * - Únicos: as listas vêm na mesma ordem nas duas línguas (conferido no diagnóstico),
 *   então o n-ésimo único em português é o n-ésimo em inglês.
 * - Grupos de bases com o mesmo tamanho nas duas línguas também são alinhados.
 */
export function buildTranslation(
  enItems: TradeItemsData,
  ptItems: TradeItemsData,
  enStatic: TradeStaticData,
  ptStatic: TradeStaticData
): Map<string, string> {
  const map = new Map<string, string>()
  const put = (pt: string | undefined, en: string | undefined): void => {
    if (pt && en && !map.has(normKey(pt))) map.set(normKey(pt), en)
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
    if (pb.length === eb.length) pb.forEach((p, i) => put(p.type, eb[i].type))
  }
  return map
}

export interface StatMatcher {
  id: string
  group: string
  regex: RegExp
}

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
      const pattern = e.text
        .split('#')
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join(NUM)
        .replace(/\\\+\(\[\+-\]\?/g, '([+-]?') // "+#" no template
      out.push({ id: e.id, group: g.id, regex: new RegExp(`^${pattern}$`, 'i') })
    }
  }
  return out
}

export interface MatchedMod {
  id: string
  text: string
  value: number | null
}

const SUFFIX_GROUP: [RegExp, string][] = [
  [/^impl/i, 'implicit'],
  [/^run/i, 'rune'],
  [/^(enchant|encant)/i, 'enchant'],
  [/^(desecr|profan)/i, 'desecrated'],
  [/^(fractur|fratur)/i, 'fractured'],
  [/^(craft|cria|fabric)/i, 'crafted']
]

/** Reconhece as linhas de mods do item e devolve o id do stat e o valor. */
export function matchMods(lines: string[], matchers: StatMatcher[]): MatchedMod[] {
  const out: MatchedMod[] = []
  const seen = new Set<string>()
  for (const raw of lines) {
    let line = raw.replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1').trim()
    let group = 'explicit'
    const suffix = /\s*\(([^)]+)\)$/.exec(line)
    if (suffix) {
      const found = SUFFIX_GROUP.find(([re]) => re.test(suffix[1]))
      if (!found) continue
      group = found[1]
      line = line.slice(0, suffix.index).trim()
    }
    // Só procuramos explícitos, implícitos e profanados; runas e encantamentos pesam pouco no preço.
    if (!['explicit', 'implicit', 'desecrated', 'fractured'].includes(group)) continue
    const lookIn = group === 'fractured' ? 'fractured' : group
    for (const m of matchers) {
      if (m.group !== lookIn) continue
      const r = m.regex.exec(line)
      if (!r) continue
      const nums = r.slice(1).map((n) => parseFloat(n.replace(',', '.'))).filter((n) => Number.isFinite(n))
      const value = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null
      if (!seen.has(m.id)) {
        seen.add(m.id)
        out.push({ id: m.id, text: line, value })
      }
      break
    }
  }
  return out
}
