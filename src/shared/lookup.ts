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

/** Texto curto para etiquetas: "1.2 div" ou "35 ex". */
export function formatPrice(p: Pick<PriceEntry, 'exalted' | 'divine'>, qty = 1): string {
  const div = p.divine * qty
  const ex = p.exalted * qty
  if (div >= 1) return `${trim(div)} div`
  return `${trim(ex)} ex`
}

function trim(v: number): string {
  if (v >= 100) return String(Math.round(v))
  if (v >= 10) return (Math.round(v * 10) / 10).toString()
  if (v >= 1) return (Math.round(v * 100) / 100).toString()
  return (Math.round(v * 1000) / 1000).toString()
}

/**
 * Preço inteiro como se anuncia no jogo (não existe 0,9 Exalted):
 * até 2 Divines, em Exalted inteiros (mínimo 1); acima disso, em Divines inteiros.
 */
/**
 * Equivalente em Chaos, para quem prefere anunciar em Chaos ("≈ 2 chaos").
 * Só aparece de 1 Chaos até 2 Divines, que é onde o Chaos é a moeda natural.
 */
export function chaosHint(exalted: number, chaosInExalted: number | undefined, divineInExalted: number): string | null {
  if (!chaosInExalted || chaosInExalted <= 1) return null
  if (exalted < chaosInExalted * 0.95 || (divineInExalted > 0 && exalted >= 2 * divineInExalted)) return null
  const c = exalted / chaosInExalted
  return `≈ ${c < 10 ? Math.round(c * 10) / 10 : Math.round(c)} chaos`.replace('.', ',')
}

export function wholePrice(exalted: number, divineInExalted: number): string {
  if (divineInExalted > 0 && exalted >= 2 * divineInExalted) return `${Math.round(exalted / divineInExalted)} div`
  return `${Math.max(1, Math.round(exalted))} ex`
}
