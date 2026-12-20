import { findPrice, formatPrice, normName } from './lookup'
import type { ParsedItem } from './itemText'
import type { PriceEntry } from './types'

export type PriceCheckResult =
  | { kind: 'priced'; item: ParsedItem; entry: PriceEntry; unit: string; total: string | null }
  | { kind: 'rare'; item: ParsedItem }
  | { kind: 'unknown'; item: ParsedItem }

/** Cruza o item copiado com a tabela de preços. */
export function priceCheck(index: Map<string, PriceEntry[]>, item: ParsedItem): PriceCheckResult {
  if (item.rarity === 'Rare' || item.rarity === 'Magic') {
    // Raros e mágicos ficam para a fase 5 ("verificar no trade").
    return { kind: 'rare', item }
  }

  let entry: PriceEntry | undefined
  if (item.rarity === 'Unique') {
    const list = index.get(normName(item.name)) ?? []
    const wantCorrupted = item.corrupted
    const sameState = list.filter((e) => (e.variant ?? '').includes('corrompido') === wantCorrupted)
    entry = (sameState.length ? sameState : list).sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))[0]
  } else {
    entry =
      findPrice(index, item.name) ??
      (item.gemLevel ? findPrice(index, `${item.name} (Level ${item.gemLevel})`) : undefined) ??
      (item.baseType ? findPrice(index, item.baseType) : undefined)
  }
  if (!entry) return { kind: 'unknown', item }
  return {
    kind: 'priced',
    item,
    entry,
    unit: formatPrice(entry),
    total: item.stackSize > 1 ? formatPrice(entry, item.stackSize) : null
  }
}
