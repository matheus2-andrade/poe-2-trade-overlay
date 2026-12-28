/* Lotes de mapas: juntam os mapas feitos com o mesmo setup, com o que ele custou, para comparar um setup com outro. */
import { openMap, type MapLog, type MapRecord } from './mapSession'
import type { Rates } from './money'
import type { PriceSnapshot } from './types'

export interface BatchCost {
  /** O que foi comprado: "Tabuletas de Abismo". */
  label: string
  amount: number
  /** Id da moeda no poe.ninja ("divine", "chaos", "exalted"…). */
  currency: string
  /** Quantos mapas a compra dura: uma tabuleta normal dura 10, um mapa dura 1. */
  maps: number
  /** Quanto valia 1 unidade da moeda, em Divine, quando o custo foi digitado; vazio enquanto não há cotação. */
  divine?: number
}

export interface MapBatch {
  id: number
  name: string
  costs: BatchCost[]
}

/** O que a janela pede para mudar. */
export type MapAction =
  /** Cria um lote vazio ou com o nome e os custos de outro, e ele passa a receber os próximos mapas. */
  | { type: 'create'; copy?: number }
  | { type: 'rename'; id: number; name: string }
  | { type: 'addCost'; id: number }
  | { type: 'editCost'; id: number; index: number; patch: Partial<Omit<BatchCost, 'divine'>> }
  | { type: 'removeCost'; id: number; index: number }
  /** Os mapas do lote apagado continuam no histórico. */
  | { type: 'remove'; id: number }
  /** Lote dos próximos mapas. */
  | { type: 'use'; id: number | null }
  | { type: 'assign'; map: number; batch: number | null }
  /** Apaga os mapas sem lote. */
  | { type: 'clear' }

/** Quantos Divine vale 1 unidade da moeda. */
export type CurrencyValue = (currency: string) => number | undefined

export const MAX_COSTS = 10
/** Uma tabuleta normal dura 10 mapas. */
export const NEW_COST: BatchCost = { label: '', amount: 0, currency: 'divine', maps: 10, divine: 1 }
/** Com menos mapas que isto, um único drop bom ainda muda muito a média. */
export const ENOUGH_MAPS = 10

export function currencyValue(snap: PriceSnapshot | null | undefined): CurrencyValue {
  return (id) => {
    if (id === 'divine') return 1
    const div = snap?.divineInExalted
    if (!div) return undefined
    if (id === 'exalted') return 1 / div
    const item = snap.items.find((i) => i.category === 'Currency' && i.id === id)
    return item && item.exalted / div
  }
}

const within = (v: unknown, min: number, max: number, or: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : or
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Guarda a cotação do dia; mudar só o nome ou a duração mantém a que já estava. */
function editCost(cost: BatchCost, patch: Partial<BatchCost>, value: CurrencyValue): BatchCost {
  const next: BatchCost = {
    label: text(patch.label ?? cost.label, 60),
    amount: within(patch.amount, 0, 1e6, cost.amount),
    currency: text(patch.currency, 80) || cost.currency,
    maps: Math.round(within(patch.maps, 1, 1000, cost.maps)),
    divine: cost.divine
  }
  return next.amount === cost.amount && next.currency === cost.currency ? next : { ...next, divine: value(next.currency) }
}

/** Preenche a cotação dos custos digitados antes de os preços chegarem. */
export function fillCosts(log: MapLog, value: CurrencyValue): MapLog {
  const waiting = (c: BatchCost): boolean => c.divine === undefined && value(c.currency) !== undefined
  if (!log.batches.some((b) => b.costs.some(waiting))) return log
  return { ...log, batches: log.batches.map((b) => ({ ...b, costs: b.costs.map((c) => (waiting(c) ? { ...c, divine: value(c.currency) } : c)) })) }
}

export function changeMaps(log: MapLog, action: MapAction, value: CurrencyValue): MapLog {
  const edit = (id: number, change: (b: MapBatch) => Partial<MapBatch>): MapLog => ({
    ...log,
    batches: log.batches.map((b) => (b.id === id ? { ...b, ...change(b) } : b))
  })
  const exists = (id: number | null): boolean => log.batches.some((b) => b.id === id)
  switch (action.type) {
    case 'create': {
      const id = Math.max(0, ...log.batches.map((b) => b.id)) + 1
      const from = log.batches.find((b) => b.id === action.copy)
      const batch: MapBatch = {
        id,
        name: from ? `${from.name} (cópia)`.slice(0, 40) : `Lote ${id}`,
        // A cópia é uma compra nova: vale a cotação de hoje.
        costs: (from?.costs ?? []).map((c) => ({ ...c, divine: value(c.currency) }))
      }
      return { ...log, batches: [batch, ...log.batches], activeBatch: id }
    }
    case 'rename':
      return edit(action.id, (b) => ({ name: text(action.name, 40) || b.name }))
    case 'addCost':
      return edit(action.id, (b) => ({ costs: [...b.costs, NEW_COST].slice(0, MAX_COSTS) }))
    case 'editCost':
      return edit(action.id, (b) => ({ costs: b.costs.map((c, i) => (i === action.index ? editCost(c, action.patch, value) : c)) }))
    case 'removeCost':
      return edit(action.id, (b) => ({ costs: b.costs.filter((_, i) => i !== action.index) }))
    case 'remove':
      return {
        ...log,
        batches: log.batches.filter((b) => b.id !== action.id),
        activeBatch: log.activeBatch === action.id ? null : log.activeBatch,
        maps: log.maps.map((m) => (m.batch === action.id ? { ...m, batch: undefined } : m))
      }
    case 'use':
      return { ...log, activeBatch: exists(action.id) ? action.id : null }
    case 'assign':
      return { ...log, maps: log.maps.map((m) => (m.number === action.map ? { ...m, batch: exists(action.batch) ? action.batch! : undefined } : m)) }
    case 'clear':
      // O mapa em andamento é sempre o primeiro da lista.
      return { ...log, start: log.maps[0]?.batch === undefined ? null : log.start, maps: log.maps.filter((m) => m.batch !== undefined) }
  }
}

export const batchOf = (log: MapLog, map: MapRecord): MapBatch | undefined => log.batches.find((b) => b.id === map.batch)

/**
 * Custo de cada mapa do lote, em Exalted de hoje. Cada compra é dividida pelos mapas que ela dura:
 * assim a média já está certa no meio do lote, e quem passa disso conta como se comprasse de novo.
 */
export function costPerMap(batch: MapBatch | undefined, { divineInExalted: div }: Rates): number {
  return (batch?.costs ?? []).reduce((sum, c) => sum + ((c.divine ?? 0) * c.amount * div) / c.maps, 0)
}

/** Tem custo digitado que ainda não entrou na conta, por falta de cotação. */
export const costMissing = (batch: MapBatch | undefined): boolean => !!batch?.costs.some((c) => c.amount > 0 && c.divine === undefined)

/**
 * Quanto o mapa rendeu, antes do custo. Vale o que ele deu em Divine no dia: o Exalted perde valor
 * durante a liga, e um mapa antigo pareceria pior do que foi.
 */
export function gainOf(m: MapRecord, { divineInExalted: div }: Rates): number | undefined {
  return m.profitDivine !== undefined && div > 0 ? m.profitDivine * div : m.profitExalted
}

/** Lucro do mapa, já sem o custo do lote dele. */
export function netOf(log: MapLog, m: MapRecord, rates: Rates): number | undefined {
  const gain = gainOf(m, rates)
  return gain === undefined ? undefined : gain - costPerMap(batchOf(log, m), rates)
}

export interface MapSummary {
  /** Só os mapas encerrados com lucro medido entram nas contas. */
  maps: number
  /** Lucro somado, já sem os custos, em Exalted. */
  exalted: number
  /** Custos somados. */
  cost: number
  minutes: number
  /** Mapas com leitura incompleta. */
  partial: number
  /** Média sem o mapa que mais rendeu, para ver se o resultado depende de um drop só. */
  withoutBest?: number
}

export function summarize(log: MapLog, maps: MapRecord[], rates: Rates, now = new Date().toISOString()): MapSummary {
  const open = openMap(log, now)
  const done = maps.filter((m) => m.endedAt && m.profitExalted !== undefined && m.number !== open?.number)
  const nets = done.map((m) => netOf(log, m, rates)!)
  const exalted = nets.reduce((t, v) => t + v, 0)
  return {
    maps: done.length,
    exalted,
    cost: done.reduce((t, m) => t + costPerMap(batchOf(log, m), rates), 0),
    minutes: done.reduce((t, m) => t + (Date.parse(m.endedAt!) - Date.parse(m.startedAt)) / 60_000, 0),
    partial: done.filter((m) => m.partial).length,
    withoutBest: done.length > 2 ? (exalted - Math.max(...nets)) / (done.length - 1) : undefined
  }
}

export const mapsOf = (log: MapLog, batch: MapBatch): MapRecord[] => log.maps.filter((m) => m.batch === batch.id)
