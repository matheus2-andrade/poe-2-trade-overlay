/* Lotes de mapas: juntam os mapas feitos com o mesmo setup, com o que ele custou, para comparar um setup com outro. */
import { openMap, type MapLog, type MapRecord } from './mapSession'
import type { Rates } from './money'
import type { PriceSnapshot } from './types'

export interface BatchCost {
  /** Único dentro do lote: é por ele que um mapa diz o que não gastou. */
  id: number
  /** O que foi comprado: "Tabuletas de Abismo". */
  label: string
  amount: number
  /** Id da moeda no poe.ninja ("divine", "chaos", "exalted"…). */
  currency: string
  /** Quantos mapas a compra dura: uma tabuleta normal dura 10, um mapa dura 1. */
  maps: number
  /** Quanto valia 1 unidade da moeda, em Divine, quando o custo foi digitado; vazio enquanto não há cotação. */
  divine?: number
  /** Página da compra, como uma busca no trade. */
  link?: string
}

/** Ganho que a leitura do inventário não vê, como um raro vendido; negativo é um gasto a mais. */
export interface MapExtra {
  amount: number
  currency: string
  /** Quanto valia 1 unidade da moeda, em Divine, quando foi digitado. */
  divine?: number
}

/** Mudanças em um ou mais mapas; o que não vem fica como está. */
export interface MapPatch {
  /** Vazio volta para "Mapa 12". */
  name?: string
  lost?: boolean
  /** null tira do lote. */
  batch?: number | null
  /** Se os mapas gastaram este custo do lote. */
  uses?: { cost: number; on: boolean }
  /** Valor zero apaga. */
  extra?: { amount?: number; currency?: string }
}

export interface MapBatch {
  id: number
  name: string
  costs: BatchCost[]
}

/** O que a janela pede para mudar. */
export type MapAction =
  /** Cria o lote que o jogador confirmou; com `use` false, ele não recebe os próximos mapas. */
  | { type: 'create'; name?: string; costs?: BatchCost[]; use?: boolean }
  | { type: 'rename'; id: number; name: string }
  | { type: 'addCost'; id: number }
  | { type: 'editCost'; id: number; index: number; patch: Partial<Omit<BatchCost, 'id' | 'divine'>> }
  | { type: 'removeCost'; id: number; index: number }
  /** Os mapas do lote apagado continuam no histórico. */
  | { type: 'remove'; id: number }
  /** Lote dos próximos mapas. */
  | { type: 'use'; id: number | null }
  | { type: 'editMaps'; maps: number[]; patch: MapPatch }
  | { type: 'removeMaps'; maps: number[] }
  /** Apaga os mapas sem lote. */
  | { type: 'clear' }

/** Quantos Divine vale 1 unidade da moeda. */
export type CurrencyValue = (currency: string) => number | undefined

export const MAX_COSTS = 10
/** Uma tabuleta normal dura 10 mapas. */
const NEW_COST: Omit<BatchCost, 'id'> = { label: '', amount: 0, currency: 'divine', maps: 10, divine: 1 }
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

/** O endereço completo de uma página da web; undefined se o texto não for um. */
export function webLink(v: string): string | undefined {
  const typed = v.trim()
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`)
    // O navegador só abre páginas: nada de file: ou de programas do Windows.
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') && !/\s/.test(typed) && url.href.length <= 4000 ? url.href : undefined
  } catch {
    return undefined
  }
}

/** Guarda a cotação do dia; mudar só o nome ou a duração mantém a que já estava. */
function editCost(cost: BatchCost, patch: Partial<BatchCost>, value: CurrencyValue): BatchCost {
  const next: BatchCost = {
    id: cost.id,
    label: text(patch.label ?? cost.label, 60),
    amount: within(patch.amount, 0, 1e6, cost.amount),
    currency: text(patch.currency, 80) || cost.currency,
    maps: Math.round(within(patch.maps, 1, 1000, cost.maps)),
    divine: cost.divine,
    link: patch.link === undefined ? cost.link : webLink(patch.link)
  }
  return next.amount === cost.amount && next.currency === cost.currency ? next : { ...next, divine: value(next.currency) }
}

/** Preenche a cotação dos custos digitados antes de os preços chegarem. */
export function fillCosts(log: MapLog, value: CurrencyValue): MapLog {
  const waiting = (c: BatchCost | MapExtra | undefined): boolean => !!c && c.divine === undefined && value(c.currency) !== undefined
  if (!log.batches.some((b) => b.costs.some(waiting)) && !log.maps.some((m) => waiting(m.extra))) return log
  const fill = <T extends BatchCost | MapExtra>(c: T): T => (waiting(c) ? { ...c, divine: value(c.currency) } : c)
  return {
    ...log,
    batches: log.batches.map((b) => ({ ...b, costs: b.costs.map(fill) })),
    maps: log.maps.map((m) => (m.extra ? { ...m, extra: fill(m.extra) } : m))
  }
}

/** Até a 0.36 os custos não tinham id. */
export const withCostIds = (batches: MapBatch[]): MapBatch[] =>
  batches.map((b) => ({ ...b, costs: b.costs.map((c, i) => ({ ...c, id: c.id ?? i + 1 })) }))

function editMap(log: MapLog, m: MapRecord, patch: MapPatch, value: CurrencyValue): MapRecord {
  const next = { ...m }
  if (patch.name !== undefined) next.name = text(patch.name, 40) || undefined
  if (patch.lost !== undefined) next.lost = patch.lost || undefined
  if (patch.batch !== undefined) {
    const batch = log.batches.find((b) => b.id === patch.batch)?.id
    // O que o mapa não gastou é do lote antigo.
    if (batch !== m.batch) next.skip = undefined
    next.batch = batch
  }
  if (patch.uses) {
    const { cost, on } = patch.uses
    const others = (m.skip ?? []).filter((id) => id !== cost)
    const skip = on ? others : [...others, cost]
    next.skip = skip.length ? skip : undefined
  }
  if (patch.extra) {
    const amount = within(patch.extra.amount, -1e6, 1e6, m.extra?.amount ?? 0)
    const currency = text(patch.extra.currency, 80) || m.extra?.currency || 'divine'
    const same = m.extra?.amount === amount && m.extra.currency === currency
    if (!same) next.extra = amount ? { amount, currency, divine: value(currency) } : undefined
  }
  return next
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
      const batch: MapBatch = {
        id,
        name: text(action.name, 40) || `Lote ${id}`,
        // Linha em branco não é custo.
        costs: (action.costs ?? []).filter((c) => c.amount || c.label || c.link).slice(0, MAX_COSTS).map((c, i) => ({ ...c, id: i + 1 }))
      }
      return { ...log, batches: [batch, ...log.batches], activeBatch: action.use === false ? log.activeBatch : id }
    }
    case 'rename':
      return edit(action.id, (b) => ({ name: text(action.name, 40) || b.name }))
    case 'addCost':
      return edit(action.id, (b) => ({ costs: [...b.costs, { ...NEW_COST, id: Math.max(0, ...b.costs.map((c) => c.id)) + 1 }].slice(0, MAX_COSTS) }))
    case 'editCost':
      return edit(action.id, (b) => ({ costs: b.costs.map((c, i) => (i === action.index ? editCost(c, action.patch, value) : c)) }))
    case 'removeCost': {
      const gone = log.batches.find((b) => b.id === action.id)?.costs[action.index]?.id
      return {
        ...edit(action.id, (b) => ({ costs: b.costs.filter((_, i) => i !== action.index) })),
        // O próximo custo pode ganhar o mesmo id.
        maps: log.maps.map((m) => (m.batch === action.id && m.skip ? { ...m, skip: m.skip.filter((id) => id !== gone) } : m))
      }
    }
    case 'remove':
      return {
        ...log,
        batches: log.batches.filter((b) => b.id !== action.id),
        activeBatch: log.activeBatch === action.id ? null : log.activeBatch,
        maps: log.maps.map((m) => (m.batch === action.id ? { ...m, batch: undefined, skip: undefined } : m))
      }
    case 'use':
      return { ...log, activeBatch: exists(action.id) ? action.id : null }
    case 'editMaps': {
      const maps = log.maps.map((m) => (action.maps.includes(m.number) ? editMap(log, m, action.patch, value) : m))
      // Mapa perdido acabou: o próximo aperto do atalho começa outro.
      return { ...log, maps, start: maps[0]?.lost ? null : log.start }
    }
    case 'removeMaps': {
      const gone = (m: MapRecord | undefined): boolean => !!m && action.maps.includes(m.number)
      return { ...log, start: gone(log.maps[0]) ? null : log.start, maps: log.maps.filter((m) => !gone(m)) }
    }
    case 'clear':
      // O mapa em andamento é sempre o primeiro da lista.
      return { ...log, start: log.maps[0]?.batch === undefined ? null : log.start, maps: log.maps.filter((m) => m.batch !== undefined) }
  }
}

/** Lote ainda não criado, num registro só dele: as mesmas ações do lote pronto valem aqui. */
export function draftBatch(log: MapLog, value: CurrencyValue, from?: MapBatch): MapLog {
  const next = Math.max(0, ...log.batches.map((b) => b.id)) + 1
  const batch: MapBatch = {
    id: 1,
    name: from ? `${from.name} (cópia)`.slice(0, 40) : `Lote ${next}`,
    // A cópia é uma compra nova: vale a cotação de hoje.
    costs: from ? from.costs.map((c) => ({ ...c, divine: value(c.currency) })) : [{ ...NEW_COST, id: 1 }]
  }
  return { start: null, maps: [], batches: [batch], activeBatch: 1 }
}

export const batchOf = (log: MapLog, map: MapRecord): MapBatch | undefined => log.batches.find((b) => b.id === map.batch)

/**
 * Custo de cada mapa do lote, em Exalted de hoje. Cada compra é dividida pelos mapas que ela dura:
 * assim a média já está certa no meio do lote, e quem passa disso conta como se comprasse de novo.
 */
export function costPerMap(batch: MapBatch | undefined, { divineInExalted: div }: Rates): number {
  return (batch?.costs ?? []).reduce((sum, c) => sum + ((c.divine ?? 0) * c.amount * div) / c.maps, 0)
}

/** O lote com só os custos que o mapa gastou. */
export function spentBy(log: MapLog, map: MapRecord): MapBatch | undefined {
  const batch = batchOf(log, map)
  return batch && map.skip ? { ...batch, costs: batch.costs.filter((c) => !map.skip!.includes(c.id)) } : batch
}

export const costOf = (log: MapLog, map: MapRecord, rates: Rates): number => costPerMap(spentBy(log, map), rates)

/** Falta cotação para algum valor deste mapa. */
export const mapMissing = (log: MapLog, m: MapRecord): boolean => costMissing(spentBy(log, m)) || (!!m.extra && m.extra.divine === undefined)

/** Tem custo digitado que ainda não entrou na conta, por falta de cotação. */
export const costMissing = (batch: MapBatch | undefined): boolean => !!batch?.costs.some((c) => c.amount > 0 && c.divine === undefined)

/**
 * Quanto o mapa rendeu, antes do custo. Vale o que ele deu em Divine no dia: o Exalted perde valor
 * durante a liga, e um mapa antigo pareceria pior do que foi.
 */
export function gainOf(m: MapRecord, { divineInExalted: div }: Rates): number | undefined {
  const read = m.profitDivine !== undefined && div > 0 ? m.profitDivine * div : m.profitExalted
  if (read === undefined && !m.lost && !m.extra) return undefined
  return (read ?? 0) + (m.extra?.amount ?? 0) * (m.extra?.divine ?? 0) * div
}

/** Lucro do mapa, já sem o custo do lote dele. */
export function netOf(log: MapLog, m: MapRecord, rates: Rates): number | undefined {
  const gain = gainOf(m, rates)
  return gain === undefined ? undefined : gain - costOf(log, m, rates)
}

export interface MapSummary {
  /** Só entram nas contas os mapas com lucro medido ou digitado e os perdidos. */
  maps: number
  /** Lucro somado, já sem os custos, em Exalted. */
  exalted: number
  /** Custos somados. */
  cost: number
  minutes: number
  /** Quantos deles têm a duração medida. */
  timed: number
  lost: number
  /** Mapas com leitura incompleta. */
  partial: number
  /** Média sem o mapa que mais rendeu, para ver se o resultado depende de um drop só. */
  withoutBest?: number
}

export function summarize(log: MapLog, maps: MapRecord[], rates: Rates, now = new Date().toISOString()): MapSummary {
  const open = openMap(log, now)
  const done = maps.filter((m) => gainOf(m, rates) !== undefined && m.number !== open?.number)
  const timed = done.filter((m) => m.endedAt)
  const nets = done.map((m) => netOf(log, m, rates)!)
  const exalted = nets.reduce((t, v) => t + v, 0)
  return {
    maps: done.length,
    exalted,
    cost: done.reduce((t, m) => t + costOf(log, m, rates), 0),
    timed: timed.length,
    lost: done.filter((m) => m.lost).length,
    minutes: timed.reduce((t, m) => t + (Date.parse(m.endedAt!) - Date.parse(m.startedAt)) / 60_000, 0),
    partial: done.filter((m) => m.partial || mapMissing(log, m)).length,
    withoutBest: done.length > 2 ? (exalted - Math.max(...nets)) / (done.length - 1) : undefined
  }
}

export const mapsOf = (log: MapLog, batch: MapBatch): MapRecord[] => log.maps.filter((m) => m.batch === batch.id)
