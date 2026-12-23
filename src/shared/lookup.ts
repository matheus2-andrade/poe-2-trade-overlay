import type { PriceEntry, PriceSnapshot } from './types'

export const normName = (s: string): string => s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim()

/** Índice por nome para a fase 2 (Ctrl+C) e a fase 3 (inventário). */
export function buildIndex(snapshot: PriceSnapshot): Map<string, PriceEntry[]> {
  const idx = new Map<string, PriceEntry[]>()
  for (const it of snapshot.items) {
    const k = normName(it.name)
    const list = idx.get(k)
    if (list) list.push(it)
    else idx.set(k, [it])
  }
  return idx
}

/** Acha o preço pelo nome exato do item, como aparece no texto do jogo. */
export function findPrice(index: Map<string, PriceEntry[]>, name: string): PriceEntry | undefined {
  const list = index.get(normName(name))
  if (!list?.length) return undefined
  // Sem variante informada, prefere a entrada com mais volume (a mais "típica").
  return [...list].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))[0]
}
