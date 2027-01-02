/* Janela de preço ajustável (Ctrl+Alt+letra): o jogador escolhe quais atributos contam e os limites de cada um. */
import { rollQuality, type Feature } from './itemFeatures'
import type { ParsedItem } from './itemText'
import type { Rates } from './money'
import { bound, buildFeatureQuery, MAX_FILTERS, stepsFor, type Step } from './tradeQuery'
import type { TradeResult } from './types'
import type { UpgradeData } from './upgrade'

export { MAX_FILTERS }

export interface AdjustRow {
  label: string
  /** null: o mod não tem número, basta o item ter. */
  value: number | null
  range?: [min: number, max: number]
  /** Rolagem perto do máximo. */
  good: boolean
  on: boolean
  min: number | null
  max: number | null
}

export interface AdjustData {
  /** Uma por aperto do atalho: respostas de um item anterior são ignoradas. */
  id: number
  name: string
  englishName?: string
  rows: AdjustRow[]
  /** Presente quando dá para escolher entre a base do item e qualquer uma da categoria. */
  baseType?: string
  /** Presente quando dá para escolher se a corrupção conta. */
  corrupted?: boolean
  notes: string[]
  rates: Rates
  /** Presente quando dá para buscar uma melhoria para o item. */
  upgrade?: UpgradeData
  /** Abre já no modo Melhoria, sem buscar o preço. */
  startUpgrade?: boolean
}

export type AdjustLimits = Pick<AdjustRow, 'on' | 'min' | 'max'>

export interface AdjustSearch {
  id: number
  /** Na mesma ordem de AdjustData.rows. */
  rows: AdjustLimits[]
  sameBase: boolean
  anyCorruption: boolean
  /** Aceita anúncios em que falta um dos atributos marcados. */
  oneMissing: boolean
}

/** Resposta da busca feita ao abrir, com o que ficou valendo nela. */
export interface AdjustStart {
  result: AdjustResult
  rows?: AdjustLimits[]
  oneMissing?: boolean
  sameBase?: boolean
}

export type AdjustResult = Exclude<TradeResult, { kind: 'searching' }>

/** A comparação do Ctrl+letra que deu resultado, para a janela abrir nela. */
export const startStep = (item: ParsedItem, features: Feature[], step = 0, ownBase = false): Step => stepsFor(item, features, ownBase)[step]

/** O que entrou na comparação vem marcado, com os mesmos limites. */
export function adjustRows(item: ParsedItem, features: Feature[], index?: number, dropped: string[] = [], ownBase = false): AdjustRow[] {
  const step = startStep(item, features, index, ownBase)
  const used = step.features.filter((f) => !dropped.includes(f.id)).slice(0, MAX_FILTERS)
  return features.map((f) => {
    const limits: { min?: number; max?: number } = bound(f, step.slack) ?? {}
    return {
      label: f.label,
      value: f.value,
      range: f.range,
      good: (rollQuality(f) ?? 0) >= 0.8,
      on: used.includes(f),
      min: limits.min ?? null,
      max: limits.max ?? null
    }
  })
}

export function buildAdjustedQuery(
  item: ParsedItem,
  features: Feature[],
  search: Pick<AdjustSearch, 'rows' | 'sameBase' | 'anyCorruption' | 'oneMissing'>,
  base: { category?: string; baseType?: string },
  recent = false
): Record<string, unknown> {
  const chosen = features.flatMap((f, i): Feature[] => {
    const row = search.rows[i]
    if (!row?.on) return []
    const limits = { ...(row.min === null ? {} : { min: row.min }), ...(row.max === null ? {} : { max: row.max }) }
    return [{ ...f, minor: false, limits }]
  })
  return buildFeatureQuery(item, chosen, {
    slack: { value: 0 },
    category: search.sameBase && base.baseType ? undefined : base.category,
    baseType: base.baseType,
    anyCorruption: search.anyCorruption,
    missing: search.oneMissing ? 1 : 0,
    recent
  })
}

/** Número digitado: aceita vírgula ou ponto. Vazio é "sem limite"; undefined é texto que não é número. */
export function parseLimit(text: string): number | null | undefined {
  const t = text.trim().replace(',', '.')
  if (!t) return null
  return /^[+-]?\d+(\.\d+)?$/.test(t) ? Number(t) : undefined
}

/** Há quanto tempo o anúncio está no ar: "12 min", "5 h", "3 dias". */
export function listedAgo(iso: string | undefined, now = Date.now()): string {
  const at = iso ? Date.parse(iso) : NaN
  if (!Number.isFinite(at)) return '—'
  const min = Math.max(0, Math.floor((now - at) / 60_000))
  if (min < 60) return min < 1 ? 'agora' : `${min} min`
  const hours = Math.floor(min / 60)
  if (hours < 24) return `${hours} h`
  const days = Math.floor(hours / 24)
  return days === 1 ? '1 dia' : `${days} dias`
}
