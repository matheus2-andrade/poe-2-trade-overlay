import { findPrice, normName } from './lookup'
import type { ParsedItem } from './itemText'
import { formatPrice, type Rates } from './money'
import type { PriceEntry } from './types'

export type PriceCheckResult =
  | { kind: 'priced'; item: ParsedItem; entry: PriceEntry; unit: string; total: string | null }
  | { kind: 'rare'; item: ParsedItem }
  | { kind: 'unknown'; item: ParsedItem }

/** Traduz um nome do cliente em português para o nome em inglês do poe.ninja. */
export type Translate = (name: string) => string | undefined

function nameCandidates(item: ParsedItem, translate?: Translate): string[] {
  const raw = [item.name]
  if (item.gemLevel) raw.push(`${item.name} (Level ${item.gemLevel})`, `${item.name} (Nível ${item.gemLevel})`)
  const out: string[] = []
  for (const n of raw) {
    out.push(n)
    const t = translate?.(n)
    if (t) out.push(t)
  }
  return out
}

/** Cruza o item copiado com a tabela de preços do poe.ninja. */
export function priceCheck(index: Map<string, PriceEntry[]>, item: ParsedItem, rates: Rates, translate?: Translate): PriceCheckResult {
  if (item.rarity === 'Rare' || item.rarity === 'Magic') return { kind: 'rare', item }
  // Tábua branca: a tabela não separa quantos usos restam; quem dá o preço é o trade.
  if (item.rarity === 'Normal' && item.uses) return { kind: 'unknown', item }

  let entry: PriceEntry | undefined
  const names = nameCandidates(item, translate)
  if (item.rarity === 'Unique') {
    for (const n of names) {
      const list = index.get(normName(n)) ?? []
      if (!list.length) continue
      const sameState = list.filter((e) => (e.variant ?? '').includes('corrompido') === item.corrupted)
      entry = (sameState.length ? sameState : list).sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))[0]
      break
    }
  } else {
    for (const n of names) {
      entry = findPrice(index, n)
      if (entry) break
    }
    if (!entry && item.baseType) entry = findPrice(index, translate?.(item.baseType) ?? item.baseType)
  }
  if (!entry) return { kind: 'unknown', item }
  return {
    kind: 'priced',
    item,
    entry,
    unit: formatPrice(entry.exalted, rates),
    total: item.stackSize > 1 ? formatPrice(entry.exalted * item.stackSize, rates) : null
  }
}
