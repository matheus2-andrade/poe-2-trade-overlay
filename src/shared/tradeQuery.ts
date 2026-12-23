import type { ParsedItem } from './itemText'
import type { MatchedMod } from './tradeData'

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

export interface TradeListingPrice {
  amount: number
  currency: string
}

/**
 * Resumo de preços dos anúncios mais baratos, em Exalted.
 * Venda sugerida: o preço do segundo anúncio mais barato, ignorando "iscas" (o menor
 * preço quando ele é menos da metade do seguinte). Fica entre os mais baratos sem
 * vender abaixo do mercado; a tela arredonda para uma moeda inteira.
 */
export function summarize(prices: number[]): { min: number; median: number; suggested: number } | null {
  const sorted = prices.filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => a - b)
  if (!sorted.length) return null
  const clean = sorted.length > 2 && sorted[0] < sorted[1] * 0.5 ? sorted.slice(1) : sorted
  const anchor = clean[Math.min(1, clean.length - 1)]
  return { min: sorted[0], median: sorted[Math.floor((sorted.length - 1) / 2)], suggested: anchor }
}
