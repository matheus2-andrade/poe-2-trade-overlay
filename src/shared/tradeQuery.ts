import type { ParsedItem } from './itemText'
import type { MatchedMod } from './tradeData'

/** Monta a busca do site de trade para um item (raro, mágico ou único sem preço no poe.ninja). */
export function buildTradeQuery(item: ParsedItem, mods: MatchedMod[]): Record<string, unknown> {
  const query: Record<string, unknown> = { status: { option: 'online' } }
  if (item.rarity === 'Unique') {
    query.name = item.name
    if (item.baseType) query.type = item.baseType
    query.filters = { misc_filters: { filters: { corrupted: { option: item.corrupted ? 'true' : 'false' } } } }
  } else {
    // Raro: base + mods parecidos. Mágico: o nome junta afixos e base, então vai só pelos mods.
    if (item.rarity === 'Rare' && item.baseType) query.type = item.baseType
    else if (item.rarity === 'Normal') query.type = item.name
    const filters = mods.map((m) => {
      if (m.value === null || Math.abs(m.value) < 2) return { id: m.id }
      // Aceita itens com pelo menos ~85% do valor do seu (rolagens parecidas).
      // Valor negativo ("reduzido em 20%"): pede pelo menos ~85% da redução.
      return { id: m.id, value: m.value > 0 ? { min: Math.floor(m.value * 0.85) } : { max: Math.ceil(m.value * 0.85) } }
    })
    if (filters.length) {
      const need = filters.length <= 2 ? filters.length : Math.ceil(filters.length * 0.7)
      query.stats = [{ type: 'count', value: { min: need }, filters }]
    }
    query.filters = { type_filters: { filters: { rarity: { option: 'nonunique' } } } }
  }
  return { query, sort: { price: 'asc' } }
}

export interface TradeListingPrice {
  amount: number
  currency: string
}

/** Resumo de preços: o menor e a mediana dos mais baratos, em Exalted. */
export function summarize(prices: number[]): { min: number; median: number } | null {
  const sorted = prices.filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => a - b)
  if (!sorted.length) return null
  return { min: sorted[0], median: sorted[Math.floor((sorted.length - 1) / 2)] }
}
