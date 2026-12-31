import type { Feature } from './itemFeatures'
import type { ParsedItem } from './itemText'
import type { MatchedMod } from './tradeData'
import type { Comparison } from './types'

/** Monta a busca do site de trade para um item (raro, mágico, gema ou único sem preço no poe.ninja). */
export function buildTradeQuery(
  item: ParsedItem,
  allMods: MatchedMod[],
  opts: { baseType?: string; relaxed?: boolean; allMods?: boolean; status?: string } = {}
): Record<string, unknown> {
  // Implícitos vêm da base, que já entra na busca; filtrar por eles só atrapalha.
  const mods = allMods.filter((m) => m.group !== 'implicit')
  const relaxed = opts.relaxed ?? false
  // "securable" = compra imediata, o mesmo que o Mercado do jogo mostra por padrão.
  // Anúncios "negociáveis" costumam ter preços-isca bem abaixo do que realmente vende.
  const query: Record<string, unknown> = { status: { option: opts.status ?? 'securable' } }
  if (item.rarity === 'Unique') {
    query.name = item.name
    if (item.baseType) query.type = item.baseType
    query.filters = { misc_filters: { filters: { corrupted: { option: item.corrupted ? 'true' : 'false' } } } }
  } else if (item.rarity === 'Gem') {
    query.type = item.name
    query.filters = {
      ...(item.gemQuality ? { type_filters: { filters: { quality: { min: item.gemQuality } } } } : {}),
      misc_filters: {
        filters: {
          // O nível exato: a mesma gema em outro nível tem outro preço.
          ...(item.gemLevel ? { gem_level: { min: item.gemLevel, max: item.gemLevel } } : {}),
          corrupted: { option: item.corrupted ? 'true' : 'false' }
        }
      }
    }
  } else {
    // Raro: base + mods parecidos. Mágico: o nome junta afixos e base, então vai só pelos mods.
    const base = opts.baseType ?? (item.rarity === 'Rare' ? item.baseType : item.rarity === 'Normal' ? item.name : undefined)
    if (base) query.type = base
    const filters = mods.map((m) => {
      if (relaxed || m.value === null || Math.abs(m.value) < 2) return { id: m.id }
      // Aceita itens com pelo menos ~85% do valor do seu (rolagens parecidas).
      // Valor negativo ("reduzido em 20%"): pede pelo menos ~85% da redução.
      return { id: m.id, value: m.value > 0 ? { min: Math.floor(m.value * 0.85) } : { max: Math.ceil(m.value * 0.85) } }
    })
    if (filters.length) {
      // Todos: todos os mods com ~85% do valor. Normal: ~70% dos mods.
      // Folgada: metade dos mods, sem valor mínimo.
      const need = relaxed
        ? Math.max(1, Math.ceil(filters.length / 2))
        : opts.allMods || filters.length <= 2
          ? filters.length
          : Math.ceil(filters.length * 0.7)
      query.stats = [{ type: 'count', value: { min: need }, filters }]
    }
    // Item branco compara com itens brancos da mesma base; os demais, com qualquer não único.
    query.filters = {
      type_filters: { filters: { rarity: { option: item.rarity === 'Normal' ? 'normal' : 'nonunique' } } },
      // Corrompido vale outra coisa: compara só com itens no mesmo estado.
      misc_filters: { filters: { corrupted: { option: item.corrupted ? 'true' : 'false' } } }
    }
  }
  return { query, sort: { price: 'asc' } }
}

/** Quanto a busca aceita abaixo do seu item. */
export interface Slack {
  /** Parte da faixa da rolagem. Só nos únicos: num raro a faixa é a do tier, não a do mod. */
  roll?: number
  /** Parte do valor, quando não se usa a faixa. */
  value: number
  /** O mesmo para os atributos fracos: contam, mas basta ter boa parte deles. */
  weak?: number
}

export function bound(f: Feature, slack: Slack): { min?: number; max?: number } | undefined {
  if (f.value === null) return undefined
  if (f.limits) return f.limits
  const room = f.minor && slack.weak !== undefined ? slack.weak * Math.abs(f.value) : f.exact ? 0 : slack.roll !== undefined && f.range && f.range[0] !== f.range[1] ? slack.roll * (f.range[1] - f.range[0]) : slack.value * Math.abs(f.value)
  // Uma casa decimal, sempre para o lado que aceita o próprio item.
  if (f.lowerBetter) return { max: Math.ceil((f.value + room) * 10 - 1e-6) / 10 }
  return { min: Math.floor((f.value - room) * 10 + 1e-6) / 10 }
}

/** Sem login, o trade recusa buscas com filtros demais. */
export const MAX_FILTERS = 12

/**
 * `features` são só as que contam na busca, das que mais pesam para as que menos.
 * Busca só itens iguais ou melhores em cada característica. Quem compra leva o mais barato deles:
 * é esse o preço que o seu item disputa.
 */
export function buildFeatureQuery(
  item: ParsedItem,
  features: Feature[],
  opts: { slack: Slack; category?: string; baseType?: string; missing?: number; recent?: boolean; anyCorruption?: boolean }
): Record<string, unknown> {
  const used = features.slice(0, MAX_FILTERS)
  const query: Record<string, unknown> = { status: { option: 'securable' } }
  const type: Record<string, unknown> = {}
  if (item.rarity === 'Unique') {
    query.name = item.name
    if (item.baseType) query.type = item.baseType
  } else {
    // Branco só compara com branco: num mágico ou raro já há mods no caminho.
    type.rarity = { option: item.rarity === 'Normal' ? 'normal' : 'nonunique' }
    if (opts.category) type.category = { option: opts.category }
    else if (opts.baseType) query.type = opts.baseType
  }
  for (const f of used) if (f.kind === 'type') type[f.id] = bound(f, opts.slack)
  const equipment = used.filter((f) => f.kind === 'equipment')
  query.filters = {
    ...(Object.keys(type).length ? { type_filters: { filters: type } } : {}),
    ...(equipment.length ? { equipment_filters: { filters: Object.fromEntries(equipment.map((f) => [f.id, bound(f, opts.slack)])) } } : {}),
    // Corrompido vale outra coisa: compara só com itens no mesmo estado.
    ...(opts.anyCorruption ? {} : { misc_filters: { filters: { corrupted: { option: item.corrupted ? 'true' : 'false' } } } }),
    ...(opts.recent ? { trade_filters: { filters: { indexed: { option: '1day' } } } } : {})
  }
  const filter = (f: Feature, id = f.id): Record<string, unknown> => ({ id, ...(f.value === null ? {} : { value: bound(f, opts.slack) }) })
  const plain = used.filter((f) => f.kind === 'stat' && !f.alternatives?.length)
  const canMiss = (f: Feature): boolean => !opts.missing || !f.required
  const stats = plain.filter(canMiss).map((f) => filter(f))
  const groups: unknown[] = used
    .filter((f) => f.alternatives?.length)
    .map((f) => ({ type: 'count', value: { min: 1 }, filters: [f.id, ...f.alternatives!].slice(0, 3).map((id) => filter(f, id)) }))
  if (stats.length) {
    const need = stats.length - (opts.missing ?? 0)
    groups.unshift(need < stats.length && need > 0 ? { type: 'count', value: { min: need }, filters: stats } : { type: 'and', filters: stats })
  }
  const must = plain.filter((f) => !canMiss(f)).map((f) => filter(f))
  if (must.length) groups.push({ type: 'and', filters: must })
  if (groups.length) query.stats = groups
  return { query, sort: { price: 'asc' } }
}

/** Custo de uma busca a partir do qual o trade, sem login, a recusa como "complexa demais" (medido em 31/12/2026). */
export const MAX_COST = 10
/** Um grupo de stats com o mesmo texto pesa o dobro dos filtros que tem. */
const cost = (f: Feature): number => (f.alternatives?.length ? 4 : 1)

export const searchCost = (features: Feature[]): number => features.reduce((t, f) => t + cost(f), 0)

/**
 * Tira o que menos pesa até a busca caber no trade; sempre tira pelo menos um.
 * Primeiro os fracos; depois, do fim para o começo, o que não é nível de habilidade nem corrupção.
 */
export function lighten(features: Feature[], max = MAX_COST): Feature[] {
  const rank = (f: Feature): number => (f.required ? 3 : f.exact && !f.addon ? 2 : f.minor ? 0 : 1)
  const order = [...features].reverse().sort((a, b) => rank(a) - rank(b))
  const out = new Set<Feature>()
  const total = (): number => features.reduce((t, f) => t + (out.has(f) ? 0 : cost(f)), 0)
  for (const f of order) {
    if (features.length - out.size <= 1 || (out.size && total() <= max)) break
    out.add(f)
  }
  return features.filter((f) => !out.has(f))
}

export const isTooComplex = (message: string): boolean => /too complex|complex[ao]/i.test(message)

export interface Step {
  basis: Comparison['basis']
  /** Só anúncios da mesma base. */
  sameBase?: boolean
  features: Feature[]
  slack: Slack
  /** Quantos stats podem faltar. */
  missing?: number
}

/**
 * Único: igual ou melhor em tudo; depois rolagens um pouco piores; por fim só o que não é rolagem.
 * Nos que sorteiam mods entre muitos (Pale Sovereign's Demand), a combinação exata quase nunca está à venda:
 * compara com quem tem todos menos um e, se preciso, com quem tem cada um deles.
 */
export function uniqueSteps(all: Feature[]): Step[] {
  const features = all.filter((f) => !f.addon)
  const steps: Step[] = [{ basis: 'equal', features: all, slack: { roll: 0, value: 0 } }]
  const variants = features.filter((f) => f.id.includes('|'))
  if (variants.length > 1) {
    const part = (fs: Feature[]): Step => ({ basis: 'part', features: fs, slack: { roll: 0, value: 0 } })
    // O jogo lista os mods do menor para o maior: os que mais valem são buscados primeiro.
    if (variants.length > 2) steps.push(...variants.map((v) => part(variants.filter((f) => f !== v))))
    steps.push(...[...variants].reverse().map((v) => part([v])))
    return steps
  }
  if (!all.length) return steps
  if (features.length < all.length || features.some((f) => !f.exact)) steps.push({ basis: 'near', features, slack: { roll: 0.3, value: 0.12 } })
  // O nível da habilidade e a corrupção mudam o preço muito mais que as rolagens.
  const exact = features.filter((f) => f.exact)
  if (exact.length < features.length) steps.push({ basis: 'loose', features: exact, slack: { roll: 0, value: 0 } })
  return steps
}

/**
 * Raro: quase igual em tudo que pesa, com as runas; depois uns 25% abaixo e sem elas; depois só os mods que pesam, uns 40% abaixo; por fim, sem os atributos fracos e com um dos mods podendo faltar.
 * Os fracos contam com folga: sem eles, a busca acha milhares de itens piores e o preço sai baixo demais.
 */
export function rareSteps(all: Feature[]): Step[] {
  const features = all.filter((f) => !f.minor)
  const counted = [...features, ...all.filter((f) => f.minor && !f.addon && f.value !== null && f.value > 0 && !f.lowerBetter)]
  const steps: Step[] = [
    { basis: 'equal', features: [...counted, ...all.filter((f) => f.addon)], slack: { value: 0.08, weak: 0.4 } },
    { basis: 'near', features: counted, slack: { value: 0.25, weak: 0.4 } }
  ]
  const stats = features.filter((f) => f.kind === 'stat' && !f.required).length
  // Num item bom em tudo, ter cada mod mesmo mais fraco diz mais do que faltar um deles. A habilidade da base já não importa.
  const mods = features.filter((f) => !f.id.startsWith('skill.'))
  if (mods.filter((f) => !f.required).length > 2) steps.push({ basis: 'wide', features: mods, slack: { value: 0.4 } })
  if (stats > 2 || counted.length > features.length) steps.push({ basis: 'loose', features, slack: { value: 0.25 }, missing: stats > 2 ? 1 : 0 })
  return steps
}

/** Branco: igual ou melhor; depois um pouco abaixo; por fim, sem olhar o nível do item. */
export function baseSteps(features: Feature[]): Step[] {
  const rest = features.filter((f) => f.id !== 'ilvl')
  return [
    { basis: 'equal', features, slack: { value: 0 } },
    { basis: 'near', features, slack: { value: 0.05 } },
    ...(rest.length < features.length ? [{ basis: 'loose' as const, features: rest, slack: { value: 0.05 } }] : [])
  ]
}

/** As comparações de um item, da mais exigente à mais folgada. `ownBase`: começa só pela mesma base (veja baseCounts). */
export function stepsFor(item: Pick<ParsedItem, 'rarity'>, features: Feature[], ownBase = false): Step[] {
  const strong = features.filter((f) => !f.minor)
  if (item.rarity === 'Unique') return uniqueSteps(features.filter((f) => !f.minor || f.addon))
  if (item.rarity === 'Normal') return baseSteps(strong)
  const steps = rareSteps(features)
  return ownBase ? [{ ...steps[0], sameBase: true }, ...steps] : steps
}

/**
 * Junta o preço dos itens um pouco piores (piso) com o dos iguais ou melhores (teto).
 * Ninguém paga mais pelo seu do que por um melhor; e se o teto está logo acima do piso, dá para pedir o teto.
 */
export function settle(floor: number | null, ceiling: number | null): number | null {
  if (floor === null || ceiling === null) return floor ?? ceiling
  return ceiling <= floor * 1.5 ? ceiling : floor
}

/** O preço de quem está no quarto mais barato da lista, sem contar com o primeiro: ele pode ser o pior dos itens. */
export function lowerQuarter(prices: number[]): number | null {
  const sorted = prices.filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => a - b)
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(1, Math.floor((sorted.length - 1) / 4)))] : null
}

export interface TradeListingPrice {
  amount: number
  currency: string
}

/**
 * Resumo de preços dos anúncios mais baratos, em Exalted.
 * Venda sugerida: o preço do segundo anúncio mais barato, ignorando "iscas" (o menor
 * preço quando ele é menos da metade do seguinte). Fica entre os mais baratos sem
 * vender abaixo do mercado. Se o segundo custa mais de 1,5x o primeiro, vale o primeiro; a tela arredonda para uma moeda inteira.
 * Com poucos anúncios (`few`), o mais barato só é isca abaixo de um quarto do seguinte, e aí vale o seguinte: tirá-lo antes disso deixava só quem pede alto.
 */
export function summarize(prices: number[], few = false): { min: number; median: number; suggested: number } | null {
  const sorted = prices.filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => a - b)
  if (!sorted.length) return null
  const clean = sorted.length > 2 && sorted[0] < sorted[1] * (few ? 0.25 : 0.5) ? sorted.slice(1) : sorted
  // Se o segundo já é bem mais caro, ninguém paga isso com o primeiro à venda.
  const steep = clean.length > 1 && clean[1] > clean[0] * 1.5
  const anchor = clean[steep || (few && clean.length < sorted.length) ? 0 : Math.min(1, clean.length - 1)]
  return { min: sorted[0], median: sorted[Math.floor((sorted.length - 1) / 2)], suggested: anchor }
}
